#[cfg(desktop)]
use crate::commands::AppState;
#[cfg(desktop)]
use crate::models::ProxyMode;
#[cfg(desktop)]
use tauri::{
    menu::{Menu, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Manager,
};

#[cfg(desktop)]
pub fn setup_tray(app: &AppHandle) -> tauri::Result<()> {
    let show_item = MenuItem::with_id(app, "show", "打开 XCore", true, None::<&str>)?;
    let toggle_item = MenuItem::with_id(app, "toggle", "启动 / 停止代理", true, None::<&str>)?;
    let sep1 = PredefinedMenuItem::separator(app)?;
    let mode_rule = MenuItem::with_id(app, "mode_rule", "模式：规则分流", true, None::<&str>)?;
    let mode_global = MenuItem::with_id(app, "mode_global", "模式：全局代理", true, None::<&str>)?;
    let mode_direct = MenuItem::with_id(app, "mode_direct", "模式：直连模式", true, None::<&str>)?;
    let sep2 = PredefinedMenuItem::separator(app)?;
    let quit_item = MenuItem::with_id(app, "quit", "退出 XCore", true, None::<&str>)?;

    let menu = Menu::with_items(
        app,
        &[
            &show_item,
            &toggle_item,
            &sep1,
            &mode_rule,
            &mode_global,
            &mode_direct,
            &sep2,
            &quit_item,
        ],
    )?;

    let mut builder = TrayIconBuilder::with_id("xcore-tray")
        .menu(&menu)
        .tooltip("XCore")
        .on_menu_event(|app, event| {
            let app_handle = app.clone();
            match event.id.as_ref() {
                "show" => {
                    if let Some(win) = app_handle.get_webview_window("main") {
                        let _ = win.show();
                        let _ = win.set_focus();
                    }
                }
                "toggle" => {
                    tauri::async_runtime::spawn(async move {
                        let state = app_handle.state::<AppState>();
                        let connected = state.is_connected().await;
                        if connected {
                            let _ = state.disconnect(&app_handle).await;
                        } else {
                            let _ = state.connect(&app_handle).await;
                        }
                    });
                }
                "mode_rule" => {
                    tauri::async_runtime::spawn(async move {
                        let state = app_handle.state::<AppState>();
                        let _ = state.change_proxy_mode(&app_handle, ProxyMode::Rule).await;
                    });
                }
                "mode_global" => {
                    tauri::async_runtime::spawn(async move {
                        let state = app_handle.state::<AppState>();
                        let _ = state.change_proxy_mode(&app_handle, ProxyMode::Global).await;
                    });
                }
                "mode_direct" => {
                    tauri::async_runtime::spawn(async move {
                        let state = app_handle.state::<AppState>();
                        let _ = state.change_proxy_mode(&app_handle, ProxyMode::Direct).await;
                    });
                }
                "quit" => {
                    tauri::async_runtime::spawn(async move {
                        let state = app_handle.state::<AppState>();
                        let _ = state.shutdown_cleanup().await;
                        app_handle.exit(0);
                    });
                }
                _ => {}
            }
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                let app = tray.app_handle();
                if let Some(win) = app.get_webview_window("main") {
                    let _ = win.show();
                    let _ = win.set_focus();
                }
            }
        });

    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }
    builder.build(app)?;
    Ok(())
}
