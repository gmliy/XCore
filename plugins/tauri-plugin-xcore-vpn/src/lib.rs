#[cfg(desktop)]
mod desktop;
#[cfg(mobile)]
mod mobile;

mod commands;
mod error;
mod models;

pub use error::{Error, Result};
pub use models::{VpnStartArgs, VpnStatus};

#[cfg(desktop)]
use desktop::XcoreVpn;
#[cfg(mobile)]
use mobile::XcoreVpn;

use tauri::{
    plugin::{Builder, TauriPlugin},
    Manager, Runtime,
};

pub trait XcoreVpnExt<R: Runtime> {
    fn xcore_vpn(&self) -> &XcoreVpn<R>;
}

impl<R: Runtime, T: Manager<R>> XcoreVpnExt<R> for T {
    fn xcore_vpn(&self) -> &XcoreVpn<R> {
        self.state::<XcoreVpn<R>>().inner()
    }
}

pub fn init<R: Runtime>() -> TauriPlugin<R> {
    Builder::new("xcore-vpn")
        .invoke_handler(tauri::generate_handler![
            commands::start_vpn,
            commands::stop_vpn,
            commands::get_status,
        ])
        .setup(|app, api| {
            #[cfg(mobile)]
            let xcore_vpn = mobile::init(app, api)?;
            #[cfg(desktop)]
            let xcore_vpn = desktop::init(app, api)?;
            app.manage(xcore_vpn);
            Ok(())
        })
        .build()
}
