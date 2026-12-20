package com.xcore.vpn

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.NetworkRequest
import android.net.VpnService
import android.os.Build
import android.os.ParcelFileDescriptor
import androidx.core.app.NotificationCompat
import java.io.File
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicReference

class XCoreVpnService : VpnService() {

    companion object {
        const val ACTION_START = "com.xcore.vpn.START"
        const val ACTION_STOP = "com.xcore.vpn.STOP"
        const val EXTRA_CONFIG_JSON = "config_json"
        const val EXTRA_CORE_NAME = "core_name"
        const val EXTRA_IPV6 = "ipv6_enabled"
        const val EXTRA_BYPASS_APPS = "bypass_apps"
        private const val CHANNEL_ID = "xcore_vpn_channel"
        private const val NOTIFICATION_ID = 1001

        val isRunning = AtomicBoolean(false)
        val activeCoreName = AtomicReference("libbox")
        val currentNetworkType = AtomicReference("wifi")
    }

    private var tunInterface: ParcelFileDescriptor? = null
    private var engine: NativeMobileEngine? = null
    private var networkCallback: ConnectivityManager.NetworkCallback? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_START -> {
                val configJson = intent.getStringExtra(EXTRA_CONFIG_JSON) ?: return START_NOT_STICKY
                val coreName = intent.getStringExtra(EXTRA_CORE_NAME) ?: "libbox"
                val ipv6Enabled = intent.getBooleanExtra(EXTRA_IPV6, true)
                val bypassApps = intent.getStringArrayListExtra(EXTRA_BYPASS_APPS) ?: arrayListOf()
                startTunnel(configJson, coreName, ipv6Enabled, bypassApps)
            }
            ACTION_STOP -> {
                stopTunnel()
                stopSelf()
            }
        }
        return START_STICKY
    }

    override fun onRevoke() {
        stopTunnel()
        stopSelf()
        super.onRevoke()
    }

    private fun startTunnel(
        configJson: String,
        coreName: String,
        ipv6Enabled: Boolean,
        bypassApps: List<String>
    ) {
        stopTunnel()
        startForeground(NOTIFICATION_ID, buildForegroundNotification())

        val builder = Builder()
            .setSession("XCore")
            .setMtu(1400)
            .addAddress("172.19.0.1", 30)
            .addRoute("0.0.0.0", 0)
            .addDnsServer("172.19.0.2")

        if (ipv6Enabled) {
            builder.addAddress("fdfe:dcba:9876::1", 126)
            builder.addRoute("::", 0)
        }

        // Prevent routing loops by excluding XCore itself from VPN capture.
        runCatching { builder.addDisallowedApplication(packageName) }

        // Per-app bypass: user-selected packages never enter the tunnel.
        // Invalid or uninstalled package names raise NameNotFoundException
        // and are skipped so a stale entry can never crash the service.
        for (pkg in bypassApps) {
            val trimmed = pkg.trim()
            if (trimmed.isEmpty()) continue
            try {
                builder.addDisallowedApplication(trimmed)
            } catch (_: PackageManager.NameNotFoundException) {
                // Package not installed or invalid name: skip silently.
            }
        }

        val pfd = builder.establish()
            ?: throw IllegalStateException("Failed to establish Android VpnService TUN interface")
        tunInterface = pfd

        val workDir = File(filesDir, "xcore_runtime").apply { mkdirs() }
        val nativeEngine = MobileEngineRegistry.create(coreName, this)
        nativeEngine.start(configJson, pfd.fd, workDir)
        engine = nativeEngine
        activeCoreName.set(nativeEngine.name)
        isRunning.set(true)

        registerNetworkChangeCallback()
    }

    /**
     * Watches Wi-Fi <-> 4G/5G transitions and resets Libbox sockets + DNS cache
     * immediately so active streams do not stall or leak DNS.
     */
    private fun registerNetworkChangeCallback() {
        val cm = getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
        val request = NetworkRequest.Builder()
            .addCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
            .addCapability(NetworkCapabilities.NET_CAPABILITY_NOT_VPN)
            .build()

        val callback = object : ConnectivityManager.NetworkCallback() {
            override fun onAvailable(network: Network) {
                updateNetworkState(cm, network)
                engine?.resetNetwork()
            }

            override fun onCapabilitiesChanged(network: Network, caps: NetworkCapabilities) {
                val previous = currentNetworkType.get()
                val next = resolveNetworkLabel(caps)
                if (previous != next) {
                    currentNetworkType.set(next)
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                        setUnderlyingNetworks(arrayOf(network))
                    }
                    engine?.resetNetwork()
                }
            }

            override fun onLost(network: Network) {
                engine?.resetNetwork()
            }
        }
        networkCallback = callback
        cm.registerNetworkCallback(request, callback)
    }

    private fun updateNetworkState(cm: ConnectivityManager, network: Network) {
        val caps = cm.getNetworkCapabilities(network) ?: return
        currentNetworkType.set(resolveNetworkLabel(caps))
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            setUnderlyingNetworks(arrayOf(network))
        }
    }

    private fun resolveNetworkLabel(caps: NetworkCapabilities): String {
        return when {
            caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) -> "wifi"
            caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) -> "cellular"
            caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET) -> "ethernet"
            else -> "other"
        }
    }

    private fun stopTunnel() {
        networkCallback?.let { cb ->
            val cm = getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
            runCatching { cm.unregisterNetworkCallback(cb) }
        }
        networkCallback = null
        engine?.close()
        engine = null
        runCatching { tunInterface?.close() }
        tunInterface = null
        isRunning.set(false)
        stopForeground(STOP_FOREGROUND_REMOVE)
    }

    private fun buildForegroundNotification(): Notification {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val nm = getSystemService(NotificationManager::class.java)
            val channel = NotificationChannel(
                CHANNEL_ID,
                "XCore VPN Service",
                NotificationManager.IMPORTANCE_LOW
            )
            nm.createNotificationChannel(channel)
        }
        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle("XCore")
            .setContentText("VPN 隧道运行中")
            .setSmallIcon(android.R.drawable.ic_lock_lock)
            .setOngoing(true)
            .build()
    }

    override fun onDestroy() {
        stopTunnel()
        super.onDestroy()
    }
}
