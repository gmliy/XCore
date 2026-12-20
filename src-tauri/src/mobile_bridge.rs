use crate::error::{AppError, AppResult};
use tauri::{AppHandle, Runtime};
use tauri_plugin_xcore_vpn::{VpnStartArgs, VpnStatus, XcoreVpnExt};

pub fn start_mobile_vpn<R: Runtime>(
    app: &AppHandle<R>,
    config_json: String,
    ipv6_enabled: bool,
    bypass_apps: Vec<String>,
) -> AppResult<VpnStatus> {
    app.xcore_vpn()
        .start_vpn(VpnStartArgs {
            config_json,
            core_name: "libbox".to_string(),
            ipv6_enabled,
            memory_limit_mb: 32,
            bypass_apps,
        })
        .map_err(|e| AppError::Core(format!("移动端 VPN 启动失败: {}", e)))
}

pub fn stop_mobile_vpn<R: Runtime>(app: &AppHandle<R>) -> AppResult<VpnStatus> {
    app.xcore_vpn()
        .stop_vpn()
        .map_err(|e| AppError::Core(format!("移动端 VPN 停止失败: {}", e)))
}

pub fn query_mobile_vpn_status<R: Runtime>(app: &AppHandle<R>) -> AppResult<VpnStatus> {
    app.xcore_vpn()
        .get_status()
        .map_err(|e| AppError::Core(format!("读取移动端 VPN 状态失败: {}", e)))
}
