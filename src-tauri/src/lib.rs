pub mod commands;
pub mod config_gen;
pub mod core;
pub mod error;
pub mod geo;
pub mod mobile_bridge;
pub mod models;
pub mod security;
pub mod store;
pub mod subscription;
pub mod sysproxy;
pub mod tray;

use crate::commands::AppState;
use std::time::Duration;
use tauri::{Manager, RunEvent, WindowEvent};

/// Desktop-only: copies cores bundled into the app resources
/// (`resources/cores/{singbox,mihomo,xray}`) into `app_data_dir/cores/<core>/`
/// on first launch so all three kernels work out of the box. Cores already
/// present in the data directory (e.g. manually updated ones) are preserved.
#[cfg(not(any(target_os = "android", target_os = "ios")))]
fn seed_bundled_cores(app: &tauri::AppHandle) {
    fn bin_name_for(core: &str) -> &'static str {
        match core {
            "singbox" => {
                if cfg!(windows) {
                    "sing-box.exe"
                } else {
                    "sing-box"
                }
            }
            "mihomo" => {
                if cfg!(windows) {
                    "mihomo.exe"
                } else {
                    "mihomo"
                }
            }
            "xray" => {
                if cfg!(windows) {
                    "xray.exe"
                } else {
                    "xray"
                }
            }
            _ => "",
        }
    }

    // Mirrors `Path::with_extension("sha256")` used by the core downloader so
    // bundled metas line up with `inspect_core_statuses` (`sing-box.exe` ->
    // `sing-box.sha256`).
    fn meta_name_for(bin: &str) -> String {
        match bin.strip_suffix(".exe") {
            Some(stem) => format!("{}.sha256", stem),
            None => format!("{}.sha256", bin),
        }
    }

    let resource_cores = match app.path().resource_dir() {
        Ok(dir) => dir.join("resources").join("cores"),
        Err(err) => {
            eprintln!("seed cores: failed to resolve resource dir: {}", err);
            return;
        }
    };
    let app_data_dir = match app.path().app_data_dir() {
        Ok(dir) => dir,
        Err(err) => {
            eprintln!("seed cores: failed to resolve app data dir: {}", err);
            return;
        }
    };

    for core in ["singbox", "mihomo", "xray"] {
        let bin = bin_name_for(core);
        if bin.is_empty() {
            continue;
        }
        let src_bin = resource_cores.join(core).join(bin);
        if !src_bin.exists() {
            continue; // Not bundled (e.g. dev build) - nothing to seed.
        }
        let dest_dir = app_data_dir.join("cores").join(core);
        let dest_bin = dest_dir.join(bin);
        if dest_bin.exists() {
            continue; // Keep the user-managed (possibly newer) core untouched.
        }
        if let Err(err) = std::fs::create_dir_all(&dest_dir) {
            eprintln!("seed cores: mkdir {}: {}", dest_dir.display(), err);
            continue;
        }
        let meta = meta_name_for(bin);
        for (src, dst) in [
            (src_bin.clone(), dest_bin.clone()),
            (
                resource_cores.join(core).join(&meta),
                dest_bin.with_file_name(&meta),
            ),
        ] {
            if !src.exists() {
                continue;
            }
            if let Err(err) = std::fs::copy(&src, &dst) {
                eprintln!("seed cores: copy {}: {}", src.display(), err);
                continue;
            }
            #[cfg(unix)]
            {
                use std::os::unix::fs::PermissionsExt;
                if let Err(err) =
                    std::fs::set_permissions(&dst, std::fs::Permissions::from_mode(0o755))
                {
                    eprintln!("seed cores: chmod {}: {}", dst.display(), err);
                }
            }
        }
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_os::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_xcore_vpn::init())
        .setup(|app| {
            let app_data_dir = app
                .path()
                .app_data_dir()
                .expect("failed to resolve app data directory");
            let state = AppState::initialize(app_data_dir)
                .expect("failed to initialize XCore state");
            app.manage(state);

            // Background subscription auto-refresh scheduler (checks every 15 minutes).
            let handle = app.handle().clone();
            tauri::async_runtime::spawn(async move {
                let mut ticker = tokio::time::interval(Duration::from_secs(900));
                ticker.tick().await;
                loop {
                    ticker.tick().await;
                    let state = handle.state::<AppState>();
                    state.run_scheduled_subscription_updates(&handle).await;
                }
            });

            #[cfg(not(any(target_os = "android", target_os = "ios")))]
            {
                seed_bundled_cores(app.handle());
                if let Err(err) = tray::setup_tray(app.handle()) {
                    eprintln!("tray setup warning: {}", err);
                }
            }
            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { .. } = event {
                let app_handle = window.app_handle().clone();
                tauri::async_runtime::block_on(async move {
                    let state = app_handle.state::<AppState>();
                    let _ = state.shutdown_cleanup().await;
                });
            }
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_runtime_status,
            commands::get_settings,
            commands::update_settings,
            commands::list_nodes,
            commands::select_node,
            commands::test_node_latency,
            commands::test_all_latencies,
            commands::get_active_connections,
            commands::add_quick_rule,
            commands::connect_proxy,
            commands::disconnect_proxy,
            commands::set_proxy_mode,
            commands::set_core_selection,
            commands::toggle_system_proxy,
            commands::toggle_tun_mode,
            commands::list_subscriptions,
            commands::add_subscription,
            commands::import_raw_config,
            commands::refresh_subscription,
            commands::delete_subscription,
            commands::get_core_statuses,
            commands::download_core,
            commands::download_rulesets,
            commands::get_privilege_status,
            commands::install_tun_privilege_service,
            commands::get_recent_logs,
            commands::clear_logs,
            commands::get_traffic,
            commands::get_app_version,
            commands::check_for_updates,
            commands::export_config_backup,
            commands::import_config_backup,
        ])
        .build(tauri::generate_context!())
        .expect("error while building XCore application");

    app.run(|app_handle, event| {
        if let RunEvent::ExitRequested { .. } | RunEvent::Exit = event {
            let state = app_handle.state::<AppState>();
            tauri::async_runtime::block_on(async {
                let _ = state.shutdown_cleanup().await;
            });
        }
    });
}
