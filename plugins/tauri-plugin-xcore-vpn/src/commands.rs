use crate::models::{VpnStartArgs, VpnStatus};
use crate::{Result, XcoreVpnExt};
use tauri::{command, AppHandle, Runtime};

#[command]
pub(crate) async fn start_vpn<R: Runtime>(
    app: AppHandle<R>,
    args: VpnStartArgs,
) -> Result<VpnStatus> {
    app.xcore_vpn().start_vpn(args)
}

#[command]
pub(crate) async fn stop_vpn<R: Runtime>(app: AppHandle<R>) -> Result<VpnStatus> {
    app.xcore_vpn().stop_vpn()
}

#[command]
pub(crate) async fn get_status<R: Runtime>(app: AppHandle<R>) -> Result<VpnStatus> {
    app.xcore_vpn().get_status()
}
