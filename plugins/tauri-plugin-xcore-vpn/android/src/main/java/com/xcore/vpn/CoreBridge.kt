package com.xcore.vpn

import android.net.VpnService
import io.nekohasekai.libbox.BoxService
import io.nekohasekai.libbox.InterfaceUpdateListener
import io.nekohasekai.libbox.Libbox
import io.nekohasekai.libbox.LocalDNSTransport
import io.nekohasekai.libbox.NetworkInterfaceIterator
import io.nekohasekai.libbox.PlatformInterface
import io.nekohasekai.libbox.SetupOptions
import io.nekohasekai.libbox.StringIterator
import io.nekohasekai.libbox.TunOptions
import io.nekohasekai.libbox.WIFIState
import java.io.File

/**
 * Pluggable in-process native engine interface (never spawns subprocess binaries on mobile).
 * Default implementation binds gomobile Libbox (sing-box >= 1.12); additional JNI/gomobile
 * bridges for Mihomo or Xray can implement NativeMobileEngine directly.
 */
interface NativeMobileEngine {
    val name: String
    fun start(configJson: String, tunFd: Int, workingDir: File)
    fun resetNetwork()
    fun close()
}

object MobileEngineRegistry {
    fun create(coreName: String, vpnService: VpnService): NativeMobileEngine {
        return when (coreName.lowercase()) {
            "libbox", "singbox" -> LibboxMobileEngine(vpnService)
            else -> LibboxMobileEngine(vpnService)
        }
    }
}

class LibboxMobileEngine(
    private val vpnService: VpnService
) : NativeMobileEngine, PlatformInterface {

    override val name: String = "libbox"
    private var service: BoxService? = null
    private var currentTunFd: Int = -1
    private var interfaceListener: InterfaceUpdateListener? = null

    override fun start(configJson: String, tunFd: Int, workingDir: File) {
        currentTunFd = tunFd
        val opts = SetupOptions().apply {
            basePath = workingDir.absolutePath
            workingPath = workingDir.absolutePath
            tempPath = File(workingDir, "tmp").apply { mkdirs() }.absolutePath
            fixAndroidStack = true
        }
        Libbox.setup(opts)
        Libbox.setMemoryLimit(true)

        val box = Libbox.newService(configJson, this)
        box.start()
        service = box
    }

    override fun resetNetwork() {
        runCatching {
            service?.resetNetwork()
            interfaceListener?.updateDefaultInterface("", -1, false, false)
        }
    }

    override fun close() {
        runCatching { service?.close() }
        service = null
        currentTunFd = -1
    }

    override fun autoDetectInterfaceControl(fd: Int) {
        vpnService.protect(fd)
    }

    override fun openTun(options: TunOptions?): Int {
        return currentTunFd
    }

    override fun usePlatformAutoDetectInterfaceControl(): Boolean = true
    override fun useProcFS(): Boolean = false
    override fun findConnectionOwner(
        ipProtocol: Int,
        sourceAddress: String?,
        sourcePort: Int,
        destinationAddress: String?,
        destinationPort: Int
    ): Int = -1

    override fun packageNameByUid(uid: Int): String = ""
    override fun uidByPackageName(packageName: String?): Int = -1
    override fun startDefaultInterfaceMonitor(listener: InterfaceUpdateListener?) {
        interfaceListener = listener
    }

    override fun closeDefaultInterfaceMonitor(listener: InterfaceUpdateListener?) {
        interfaceListener = null
    }

    override fun getInterfaces(): NetworkInterfaceIterator? = null
    override fun underNetworkExtension(): Boolean = false
    override fun includeAllNetworks(): Boolean = false
    override fun clearDNSCache() {}
    override fun readWIFIState(): WIFIState? = null
    override fun localDNSTransport(): LocalDNSTransport? = null
    override fun systemCertificates(): StringIterator? = null
    override fun sendNotification(notification: io.nekohasekai.libbox.Notification?) {}
    override fun writeLog(message: String?) {}
}
