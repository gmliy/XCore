pub mod commands;
pub mod config_gen;
pub mod core;
pub mod error;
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

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_os::init())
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

            #[cfg(desktop)]
            {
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
