use crate::models::{VpnStartArgs, VpnStatus};
use crate::Result;
use serde::de::DeserializeOwned;
use tauri::{
    plugin::{PluginApi, PluginHandle},
    AppHandle, Runtime,
};

#[cfg(target_os = "ios")]
tauri::ios_plugin_binding!(init_plugin_xcore_vpn);

pub fn init<R: Runtime, C: DeserializeOwned>(
    _app: &AppHandle<R>,
    api: PluginApi<R, C>,
) -> Result<XcoreVpn<R>> {
    #[cfg(target_os = "android")]
    let handle = api.register_android_plugin("com.xcore.vpn", "XCoreVpnPlugin")?;
    #[cfg(target_os = "ios")]
    let handle = api.register_ios_plugin(init_plugin_xcore_vpn)?;
    Ok(XcoreVpn(handle))
}

pub struct XcoreVpn<R: Runtime>(PluginHandle<R>);

impl<R: Runtime> XcoreVpn<R> {
    pub fn start_vpn(&self, args: VpnStartArgs) -> Result<VpnStatus> {
        self.0
            .run_mobile_plugin("startVpn", args)
            .map_err(Into::into)
    }

    pub fn stop_vpn(&self) -> Result<VpnStatus> {
        self.0
            .run_mobile_plugin("stopVpn", serde_json::json!({}))
            .map_err(Into::into)
    }

    pub fn get_status(&self) -> Result<VpnStatus> {
        self.0
            .run_mobile_plugin("getStatus", serde_json::json!({}))
            .map_err(Into::into)
    }
}
