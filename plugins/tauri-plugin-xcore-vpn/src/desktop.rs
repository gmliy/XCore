use crate::models::{VpnStartArgs, VpnStatus};
use crate::Result;
use serde::de::DeserializeOwned;
use tauri::{plugin::PluginApi, AppHandle, Runtime};

pub fn init<R: Runtime, C: DeserializeOwned>(
    app: &AppHandle<R>,
    _api: PluginApi<R, C>,
) -> Result<XcoreVpn<R>> {
    Ok(XcoreVpn(app.clone()))
}

pub struct XcoreVpn<R: Runtime>(AppHandle<R>);

impl<R: Runtime> XcoreVpn<R> {
    pub fn start_vpn(&self, _args: VpnStartArgs) -> Result<VpnStatus> {
        Ok(VpnStatus {
            connected: false,
            core_name: "desktop".into(),
            network_type: "ethernet".into(),
        })
    }

    pub fn stop_vpn(&self) -> Result<VpnStatus> {
        Ok(VpnStatus {
            connected: false,
            core_name: "desktop".into(),
            network_type: "ethernet".into(),
        })
    }

    pub fn get_status(&self) -> Result<VpnStatus> {
        Ok(VpnStatus {
            connected: false,
            core_name: "desktop".into(),
            network_type: "ethernet".into(),
        })
    }
}
