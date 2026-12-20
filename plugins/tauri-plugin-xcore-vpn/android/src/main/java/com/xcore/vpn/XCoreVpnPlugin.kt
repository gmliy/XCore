package com.xcore.vpn

import android.app.Activity
import android.content.Intent
import android.net.VpnService
import androidx.activity.result.ActivityResult
import androidx.core.content.ContextCompat
import app.tauri.annotation.ActivityCallback
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin

@InvokeArg
class StartVpnArgs {
    var configJson: String = ""
    var coreName: String = "libbox"
    var ipv6Enabled: Boolean = true
    var memoryLimitMb: Int = 32
    var bypassApps: List<String> = emptyList()
}

@TauriPlugin
class XCoreVpnPlugin(private val activity: Activity) : Plugin(activity) {

    private var pendingArgs: StartVpnArgs? = null

    @Command
    fun startVpn(invoke: Invoke) {
        val args = invoke.parseArgs(StartVpnArgs::class.java)
        val prepareIntent = VpnService.prepare(activity)
        if (prepareIntent != null) {
            pendingArgs = args
            startActivityForResult(invoke, prepareIntent, "onVpnPermissionResult")
            return
        }
        launchService(args)
        invoke.resolve(buildStatusObject(connected = true))
    }

    @ActivityCallback
    fun onVpnPermissionResult(invoke: Invoke, result: ActivityResult) {
        val args = pendingArgs
        pendingArgs = null
        if (result.resultCode == Activity.RESULT_OK && args != null) {
            launchService(args)
            invoke.resolve(buildStatusObject(connected = true))
        } else {
            invoke.reject("用户拒绝了 Android VPN 授权")
        }
    }

    @Command
    fun stopVpn(invoke: Invoke) {
        val intent = Intent(activity, XCoreVpnService::class.java).apply {
            action = XCoreVpnService.ACTION_STOP
        }
        activity.startService(intent)
        invoke.resolve(buildStatusObject(connected = false))
    }

    @Command
    fun getStatus(invoke: Invoke) {
        invoke.resolve(buildStatusObject(connected = XCoreVpnService.isRunning.get()))
    }

    private fun launchService(args: StartVpnArgs) {
        val intent = Intent(activity, XCoreVpnService::class.java).apply {
            action = XCoreVpnService.ACTION_START
            putExtra(XCoreVpnService.EXTRA_CONFIG_JSON, args.configJson)
            putExtra(XCoreVpnService.EXTRA_CORE_NAME, args.coreName)
            putExtra(XCoreVpnService.EXTRA_IPV6, args.ipv6Enabled)
            putStringArrayListExtra(
                XCoreVpnService.EXTRA_BYPASS_APPS,
                ArrayList(args.bypassApps)
            )
        }
        ContextCompat.startForegroundService(activity, intent)
    }

    private fun buildStatusObject(connected: Boolean): JSObject {
        return JSObject().apply {
            put("connected", connected)
            put("coreName", XCoreVpnService.activeCoreName.get())
            put("networkType", XCoreVpnService.currentNetworkType.get())
        }
    }
}
