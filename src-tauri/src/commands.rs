use crate::config_gen::generate_core_config;
#[cfg(not(any(target_os = "android", target_os = "ios")))]
use crate::core::downloader::{
    download_and_verify_core, download_binary_rulesets, inspect_core_statuses,
};
#[cfg(not(any(target_os = "android", target_os = "ios")))]
use crate::core::privilege::{check_privilege_status, install_tun_service};
#[cfg(not(any(target_os = "android", target_os = "ios")))]
use crate::core::CoreLogLine;
use crate::core::{resolve_core, CoreManager};
use crate::error::{AppError, AppResult};
use crate::mobile_bridge;
use crate::models::{
    AppSettings, CoreBinaryStatus, CoreSelectionMode, CoreType, LatencyResult, LogEntry,
    PersistedState, PrivilegeStatus, ProxyMode, ProxyNode, RuntimeStatus, SourceFormat,
    StoredSubscription, SubscriptionView,
};
use crate::security::{generate_clash_api_secret, mask_subscription_url, redact_sensitive_text};
use crate::store::StateStore;
use crate::subscription::{fetch_subscription_text, parse_subscription_content};
use crate::sysproxy;
use chrono::{Local, Utc};
use std::collections::VecDeque;
use std::net::TcpListener;
use std::path::PathBuf;
use std::sync::Arc;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, State};
use tokio::net::TcpStream;
#[cfg(not(any(target_os = "android", target_os = "ios")))]
use tokio::sync::mpsc;
use tokio::sync::Mutex;
use uuid::Uuid;

const MAX_LOG_ENTRIES: usize = 300;

pub struct AppState {
    pub app_data_dir: PathBuf,
    pub store: StateStore,
    pub persisted: Mutex<PersistedState>,
    pub core_manager: Mutex<CoreManager>,
    pub logs: Arc<Mutex<VecDeque<LogEntry>>>,
    pub connected_since: Mutex<Option<Instant>>,
    pub clash_api_port: Mutex<Option<u16>>,
    pub clash_api_secret: Mutex<Option<String>>,
    pub last_error: Mutex<Option<String>>,
    pub mobile_connected: Mutex<bool>,
    pub mobile_network_type: Mutex<String>,
}

impl AppState {
    pub fn initialize(app_data_dir: PathBuf) -> AppResult<Self> {
        std::fs::create_dir_all(&app_data_dir)?;
        let store = StateStore::new(&app_data_dir);
        let persisted = store.load().unwrap_or_default();
        let core_manager = CoreManager::new(&app_data_dir);

        Ok(Self {
            app_data_dir,
            store,
            persisted: Mutex::new(persisted),
            core_manager: Mutex::new(core_manager),
            logs: Arc::new(Mutex::new(VecDeque::with_capacity(MAX_LOG_ENTRIES))),
            connected_since: Mutex::new(None),
            clash_api_port: Mutex::new(None),
            clash_api_secret: Mutex::new(None),
            last_error: Mutex::new(None),
            mobile_connected: Mutex::new(false),
            mobile_network_type: Mutex::new("wifi".to_string()),
        })
    }

    pub fn is_mobile_platform() -> bool {
        cfg!(any(target_os = "android", target_os = "ios"))
    }

    pub fn platform_name() -> &'static str {
        if cfg!(target_os = "macos") {
            "macos"
        } else if cfg!(target_os = "windows") {
            "windows"
        } else if cfg!(target_os = "android") {
            "android"
        } else if cfg!(target_os = "ios") {
            "ios"
        } else {
            "linux"
        }
    }

    pub async fn push_log(
        &self,
        app: Option<&AppHandle>,
        level: &str,
        source: &str,
        raw_message: &str,
    ) {
        let entry = LogEntry {
            timestamp: Local::now().format("%H:%M:%S").to_string(),
            level: level.to_string(),
            source: source.to_string(),
            message: redact_sensitive_text(raw_message),
        };
        {
            let mut logs = self.logs.lock().await;
            if logs.len() >= MAX_LOG_ENTRIES {
                logs.pop_front();
            }
            logs.push_back(entry.clone());
        }
        if let Some(handle) = app {
            let _ = handle.emit("xcore://log", &entry);
        }
    }

    pub async fn is_connected(&self) -> bool {
        if Self::is_mobile_platform() {
            *self.mobile_connected.lock().await
        } else {
            self.core_manager.lock().await.is_running()
        }
    }

    pub async fn build_runtime_status(&self) -> RuntimeStatus {
        let persisted = self.persisted.lock().await;
        let selected_node = persisted
            .settings
            .selected_node_id
            .as_deref()
            .and_then(|id| persisted.nodes.iter().find(|n| n.id == id));

        let resolved = if Self::is_mobile_platform() {
            CoreType::SingBox
        } else {
            resolve_core(persisted.settings.core_selection, selected_node)
        };

        let (connected, active_core) = if Self::is_mobile_platform() {
            (*self.mobile_connected.lock().await, CoreType::SingBox)
        } else {
            let mut cm = self.core_manager.lock().await;
            (cm.is_running(), cm.active_core())
        };

        let uptime_secs = if connected {
            self.connected_since
                .lock()
                .await
                .map(|t| t.elapsed().as_secs())
                .unwrap_or(0)
        } else {
            0
        };

        RuntimeStatus {
            connected,
            active_core,
            resolved_core: resolved,
            proxy_mode: persisted.settings.proxy_mode,
            active_node_id: selected_node.map(|n| n.id.clone()),
            active_node_name: selected_node.map(|n| n.name.clone()),
            system_proxy_enabled: persisted.settings.system_proxy_enabled && connected,
            tun_enabled: persisted.settings.tun_enabled,
            mixed_port: persisted.settings.mixed_port,
            clash_api_port: *self.clash_api_port.lock().await,
            uptime_secs,
            platform: Self::platform_name().to_string(),
            is_mobile: Self::is_mobile_platform(),
            network_type: self.mobile_network_type.lock().await.clone(),
            last_error: self.last_error.lock().await.clone(),
        }
    }

    fn allocate_loopback_port() -> u16 {
        TcpListener::bind("127.0.0.1:0")
            .and_then(|l| l.local_addr())
            .map(|a| a.port())
            .unwrap_or(9090)
    }

    pub async fn connect(&self, app: &AppHandle) -> AppResult<RuntimeStatus> {
        *self.last_error.lock().await = None;

        let (node, settings) = {
            let p = self.persisted.lock().await;
            let node = p
                .settings
                .selected_node_id
                .as_deref()
                .and_then(|id| p.nodes.iter().find(|n| n.id == id))
                .or_else(|| p.nodes.first())
                .cloned()
                .ok_or_else(|| AppError::NodeNotFound("请先添加订阅并选择节点".into()))?;
            (node, p.settings.clone())
        };

        let target_core = if Self::is_mobile_platform() {
            CoreType::SingBox
        } else {
            resolve_core(settings.core_selection, Some(&node))
        };

        let clash_port = Self::allocate_loopback_port();
        let clash_secret = generate_clash_api_secret();
        let ruleset_dir = self.app_data_dir.join("rulesets");

        let generated = generate_core_config(
            target_core,
            &node,
            &settings,
            &ruleset_dir,
            clash_port,
            &clash_secret,
            Self::is_mobile_platform(),
        )?;

        #[cfg(any(target_os = "android", target_os = "ios"))]
        {
            let status = mobile_bridge::start_mobile_vpn(
                app,
                generated.content,
                settings.ipv6_enabled,
            )?;
            *self.mobile_connected.lock().await = status.connected;
            *self.mobile_network_type.lock().await = status.network_type;
            *self.connected_since.lock().await = Some(Instant::now());
            self.push_log(
                Some(app),
                "INFO",
                "vpn",
                &format!("移动端原生 VPN 已连接（节点：{}）", node.name),
            )
            .await;
        }

        #[cfg(not(any(target_os = "android", target_os = "ios")))]
        {
            let (tx, mut rx) = mpsc::unbounded_channel::<CoreLogLine>();
            let app_clone = app.clone();
            let logs_ref = Arc::clone(&self.logs);
            tokio::spawn(async move {
                while let Some(line) = rx.recv().await {
                    let entry = LogEntry {
                        timestamp: Local::now().format("%H:%M:%S").to_string(),
                        level: line.level,
                        source: line.source,
                        message: line.message,
                    };
                    {
                        let mut buf = logs_ref.lock().await;
                        if buf.len() >= MAX_LOG_ENTRIES {
                            buf.pop_front();
                        }
                        buf.push_back(entry.clone());
                    }
                    let _ = app_clone.emit("xcore://log", &entry);
                }
            });

            let result = self
                .core_manager
                .lock()
                .await
                .switch_and_start(target_core, &generated.content, generated.extension, tx)
                .await;

            if let Err(err) = result {
                *self.last_error.lock().await = Some(err.to_string());
                self.push_log(Some(app), "ERROR", "core", &err.to_string())
                    .await;
                return Err(err);
            }

            *self.clash_api_port.lock().await = generated.clash_api_port;
            *self.clash_api_secret.lock().await = generated.clash_api_secret;
            *self.connected_since.lock().await = Some(Instant::now());

            if settings.system_proxy_enabled {
                let http_port = if target_core == CoreType::Xray {
                    settings.mixed_port.saturating_add(1)
                } else {
                    settings.mixed_port
                };
                sysproxy::enable_system_proxy(http_port)?;
            }

            self.push_log(
                Some(app),
                "INFO",
                "core",
                &format!(
                    "已启动 {:?} 内核（监听 127.0.0.1:{}，节点：{}）",
                    target_core, settings.mixed_port, node.name
                ),
            )
            .await;
        }

        let status = self.build_runtime_status().await;
        let _ = app.emit("xcore://status", &status);
        Ok(status)
    }

    pub async fn disconnect(&self, app: &AppHandle) -> AppResult<RuntimeStatus> {
        #[cfg(any(target_os = "android", target_os = "ios"))]
        {
            let _ = mobile_bridge::stop_mobile_vpn(app);
            *self.mobile_connected.lock().await = false;
        }
        #[cfg(not(any(target_os = "android", target_os = "ios")))]
        {
            let _ = sysproxy::disable_system_proxy();
            self.core_manager.lock().await.stop_active().await?;
        }
        *self.connected_since.lock().await = None;
        *self.clash_api_port.lock().await = None;
        *self.clash_api_secret.lock().await = None;

        self.push_log(Some(app), "INFO", "core", "代理已停止并清理系统设置")
            .await;

        let status = self.build_runtime_status().await;
        let _ = app.emit("xcore://status", &status);
        Ok(status)
    }

    pub async fn shutdown_cleanup(&self) -> AppResult<()> {
        if !Self::is_mobile_platform() {
            let _ = sysproxy::disable_system_proxy();
            self.core_manager.lock().await.stop_active().await?;
        }
        Ok(())
    }

    pub async fn change_proxy_mode(
        &self,
        app: &AppHandle,
        mode: ProxyMode,
    ) -> AppResult<RuntimeStatus> {
        {
            let mut p = self.persisted.lock().await;
            p.settings.proxy_mode = mode;
            self.store.save(&p)?;
        }
        if self.is_connected().await {
            return self.connect(app).await;
        }
        let status = self.build_runtime_status().await;
        let _ = app.emit("xcore://status", &status);
        Ok(status)
    }

    pub async fn run_scheduled_subscription_updates(&self, app: &AppHandle) {
        let now_epoch = Utc::now().timestamp();
        let due_subs: Vec<(String, String, String)> = {
            let p = self.persisted.lock().await;
            p.subscriptions
                .iter()
                .filter(|s| s.auto_update_hours > 0 && s.url != "local://imported")
                .filter(|s| {
                    let last = s.last_updated_epoch.unwrap_or(0);
                    now_epoch.saturating_sub(last) >= (s.auto_update_hours as i64) * 3600
                })
                .map(|s| (s.id.clone(), s.name.clone(), s.url.clone()))
                .collect()
        };

        for (sub_id, name, url) in due_subs {
            if let Ok(raw) = fetch_subscription_text(&url).await {
                if let Ok(parsed) = parse_subscription_content(&raw, Some(&sub_id)) {
                    let count = parsed.nodes.len();
                    let updated_at = Local::now().format("%Y-%m-%d %H:%M").to_string();
                    let mut p = self.persisted.lock().await;
                    p.nodes
                        .retain(|n| n.subscription_id.as_deref() != Some(sub_id.as_str()));
                    p.nodes.extend(parsed.nodes);
                    if let Some(sub) = p.subscriptions.iter_mut().find(|s| s.id == sub_id) {
                        sub.format = parsed.format;
                        sub.raw_clash_yaml = parsed.raw_clash_yaml;
                        sub.updated_at = Some(updated_at);
                        sub.last_updated_epoch = Some(now_epoch);
                    }
                    let _ = self.store.save(&p);
                    drop(p);
                    self.push_log(
                        Some(app),
                        "INFO",
                        "scheduler",
                        &format!("定时更新订阅「{}」完成，共 {} 个节点", name, count),
                    )
                    .await;
                }
            }
        }
    }
}

#[tauri::command]
pub async fn get_runtime_status(
    app: AppHandle,
    state: State<'_, AppState>,
) -> AppResult<RuntimeStatus> {
    if AppState::is_mobile_platform() {
        if let Ok(vpn) = mobile_bridge::query_mobile_vpn_status(&app) {
            *state.mobile_connected.lock().await = vpn.connected;
            *state.mobile_network_type.lock().await = vpn.network_type;
        }
    }
    Ok(state.build_runtime_status().await)
}

#[tauri::command]
pub async fn get_settings(state: State<'_, AppState>) -> AppResult<AppSettings> {
    Ok(state.persisted.lock().await.settings.clone())
}

#[tauri::command]
pub async fn update_settings(
    app: AppHandle,
    state: State<'_, AppState>,
    settings: AppSettings,
) -> AppResult<AppSettings> {
    {
        let mut p = state.persisted.lock().await;
        p.settings = settings.clone();
        state.store.save(&p)?;
    }
    if state.is_connected().await {
        let _ = state.connect(&app).await;
    }
    Ok(settings)
}

#[tauri::command]
pub async fn list_nodes(state: State<'_, AppState>) -> AppResult<Vec<ProxyNode>> {
    Ok(state.persisted.lock().await.nodes.clone())
}

#[tauri::command]
pub async fn select_node(
    app: AppHandle,
    state: State<'_, AppState>,
    node_id: String,
) -> AppResult<RuntimeStatus> {
    {
        let mut p = state.persisted.lock().await;
        if !p.nodes.iter().any(|n| n.id == node_id) {
            return Err(AppError::NodeNotFound(node_id));
        }
        p.settings.selected_node_id = Some(node_id);
        state.store.save(&p)?;
    }
    if state.is_connected().await {
        return state.connect(&app).await;
    }
    Ok(state.build_runtime_status().await)
}

async fn tcp_ping(server: &str, port: u16) -> Option<u32> {
    let start = Instant::now();
    let addr = format!("{}:{}", server, port);
    match tokio::time::timeout(Duration::from_secs(3), TcpStream::connect(&addr)).await {
        Ok(Ok(_)) => Some(start.elapsed().as_millis() as u32),
        _ => None,
    }
}

#[tauri::command]
pub async fn test_node_latency(
    state: State<'_, AppState>,
    node_id: String,
) -> AppResult<LatencyResult> {
    let (server, port) = {
        let p = state.persisted.lock().await;
        let node = p
            .nodes
            .iter()
            .find(|n| n.id == node_id)
            .ok_or_else(|| AppError::NodeNotFound(node_id.clone()))?;
        (node.server.clone(), node.port)
    };
    let ms = tcp_ping(&server, port).await;
    {
        let mut p = state.persisted.lock().await;
        if let Some(n) = p.nodes.iter_mut().find(|n| n.id == node_id) {
            n.latency_ms = ms;
        }
        let _ = state.store.save(&p);
    }
    Ok(LatencyResult {
        node_id,
        latency_ms: ms,
    })
}

#[tauri::command]
pub async fn test_all_latencies(state: State<'_, AppState>) -> AppResult<Vec<LatencyResult>> {
    let targets: Vec<(String, String, u16)> = {
        let p = state.persisted.lock().await;
        p.nodes
            .iter()
            .map(|n| (n.id.clone(), n.server.clone(), n.port))
            .collect()
    };

    let mut handles = Vec::with_capacity(targets.len());
    for (id, server, port) in targets {
        handles.push(tokio::spawn(async move {
            let latency_ms = tcp_ping(&server, port).await;
            LatencyResult {
                node_id: id,
                latency_ms,
            }
        }));
    }

    let mut results = Vec::new();
    for h in handles {
        if let Ok(r) = h.await {
            results.push(r);
        }
    }

    {
        let mut p = state.persisted.lock().await;
        for r in &results {
            if let Some(n) = p.nodes.iter_mut().find(|n| n.id == r.node_id) {
                n.latency_ms = r.latency_ms;
            }
        }
        let _ = state.store.save(&p);
    }
    Ok(results)
}

#[tauri::command]
pub async fn connect_proxy(
    app: AppHandle,
    state: State<'_, AppState>,
) -> AppResult<RuntimeStatus> {
    state.connect(&app).await
}

#[tauri::command]
pub async fn disconnect_proxy(
    app: AppHandle,
    state: State<'_, AppState>,
) -> AppResult<RuntimeStatus> {
    state.disconnect(&app).await
}

#[tauri::command]
pub async fn set_proxy_mode(
    app: AppHandle,
    state: State<'_, AppState>,
    mode: ProxyMode,
) -> AppResult<RuntimeStatus> {
    state.change_proxy_mode(&app, mode).await
}

#[tauri::command]
pub async fn set_core_selection(
    app: AppHandle,
    state: State<'_, AppState>,
    selection: CoreSelectionMode,
) -> AppResult<RuntimeStatus> {
    {
        let mut p = state.persisted.lock().await;
        p.settings.core_selection = selection;
        state.store.save(&p)?;
    }
    if state.is_connected().await {
        return state.connect(&app).await;
    }
    Ok(state.build_runtime_status().await)
}

#[tauri::command]
pub async fn toggle_system_proxy(
    app: AppHandle,
    state: State<'_, AppState>,
    enabled: bool,
) -> AppResult<RuntimeStatus> {
    let (mixed_port, active_core, connected) = {
        let mut p = state.persisted.lock().await;
        p.settings.system_proxy_enabled = enabled;
        state.store.save(&p)?;
        let cm = state.core_manager.lock().await;
        (p.settings.mixed_port, cm.active_core(), state.is_connected().await)
    };

    if connected {
        if enabled {
            let port = if active_core == CoreType::Xray {
                mixed_port.saturating_add(1)
            } else {
                mixed_port
            };
            sysproxy::enable_system_proxy(port)?;
        } else {
            sysproxy::disable_system_proxy()?;
        }
    }
    let status = state.build_runtime_status().await;
    let _ = app.emit("xcore://status", &status);
    Ok(status)
}

#[tauri::command]
pub async fn toggle_tun_mode(
    app: AppHandle,
    state: State<'_, AppState>,
    enabled: bool,
) -> AppResult<RuntimeStatus> {
    {
        let mut p = state.persisted.lock().await;
        p.settings.tun_enabled = enabled;
        state.store.save(&p)?;
    }
    if state.is_connected().await {
        return state.connect(&app).await;
    }
    Ok(state.build_runtime_status().await)
}

fn format_label(fmt: &SourceFormat) -> String {
    match fmt {
        SourceFormat::Singbox => "sing-box".to_string(),
        SourceFormat::Clash => "clash".to_string(),
        SourceFormat::Uri => "uri".to_string(),
    }
}

#[tauri::command]
pub async fn list_subscriptions(state: State<'_, AppState>) -> AppResult<Vec<SubscriptionView>> {
    let p = state.persisted.lock().await;
    let views = p
        .subscriptions
        .iter()
        .map(|s| SubscriptionView {
            id: s.id.clone(),
            name: s.name.clone(),
            url_masked: mask_subscription_url(&s.url),
            format: format_label(&s.format),
            node_count: p
                .nodes
                .iter()
                .filter(|n| n.subscription_id.as_deref() == Some(s.id.as_str()))
                .count(),
            updated_at: s.updated_at.clone(),
            auto_update_hours: s.auto_update_hours,
        })
        .collect();
    Ok(views)
}

#[tauri::command]
pub async fn add_subscription(
    app: AppHandle,
    state: State<'_, AppState>,
    name: String,
    url: String,
    auto_update_hours: u32,
) -> AppResult<SubscriptionView> {
    let raw = fetch_subscription_text(&url).await?;
    let sub_id = Uuid::new_v4().to_string();
    let parsed = parse_subscription_content(&raw, Some(&sub_id))?;
    let node_count = parsed.nodes.len();
    let updated_at = Local::now().format("%Y-%m-%d %H:%M").to_string();
    let now_epoch = Utc::now().timestamp();

    let stored = StoredSubscription {
        id: sub_id.clone(),
        name: name.clone(),
        url: url.clone(),
        format: parsed.format.clone(),
        raw_clash_yaml: parsed.raw_clash_yaml,
        updated_at: Some(updated_at.clone()),
        last_updated_epoch: Some(now_epoch),
        auto_update_hours,
    };

    {
        let mut p = state.persisted.lock().await;
        p.subscriptions.push(stored);
        if p.settings.selected_node_id.is_none() {
            if let Some(first) = parsed.nodes.first() {
                p.settings.selected_node_id = Some(first.id.clone());
            }
        }
        p.nodes.extend(parsed.nodes);
        state.store.save(&p)?;
    }

    state
        .push_log(
            Some(&app),
            "INFO",
            "subscription",
            &format!("已导入订阅「{}」，解析 {} 个节点", name, node_count),
        )
        .await;

    Ok(SubscriptionView {
        id: sub_id,
        name,
        url_masked: mask_subscription_url(&url),
        format: format_label(&parsed.format),
        node_count,
        updated_at: Some(updated_at),
        auto_update_hours,
    })
}

#[tauri::command]
pub async fn import_raw_config(
    app: AppHandle,
    state: State<'_, AppState>,
    name: String,
    content: String,
) -> AppResult<SubscriptionView> {
    let sub_id = Uuid::new_v4().to_string();
    let parsed = parse_subscription_content(&content, Some(&sub_id))?;
    let node_count = parsed.nodes.len();
    let updated_at = Local::now().format("%Y-%m-%d %H:%M").to_string();

    let stored = StoredSubscription {
        id: sub_id.clone(),
        name: name.clone(),
        url: "local://imported".to_string(),
        format: parsed.format.clone(),
        raw_clash_yaml: parsed.raw_clash_yaml,
        updated_at: Some(updated_at.clone()),
        last_updated_epoch: Some(Utc::now().timestamp()),
        auto_update_hours: 0,
    };

    {
        let mut p = state.persisted.lock().await;
        p.subscriptions.push(stored);
        if p.settings.selected_node_id.is_none() {
            if let Some(first) = parsed.nodes.first() {
                p.settings.selected_node_id = Some(first.id.clone());
            }
        }
        p.nodes.extend(parsed.nodes);
        state.store.save(&p)?;
    }

    state
        .push_log(
            Some(&app),
            "INFO",
            "subscription",
            &format!("已导入本地配置「{}」，解析 {} 个节点", name, node_count),
        )
        .await;

    Ok(SubscriptionView {
        id: sub_id,
        name,
        url_masked: "local://imported".to_string(),
        format: format_label(&parsed.format),
        node_count,
        updated_at: Some(updated_at),
        auto_update_hours: 0,
    })
}

#[tauri::command]
pub async fn refresh_subscription(
    app: AppHandle,
    state: State<'_, AppState>,
    subscription_id: String,
) -> AppResult<SubscriptionView> {
    let (name, url, auto_hours) = {
        let p = state.persisted.lock().await;
        let sub = p
            .subscriptions
            .iter()
            .find(|s| s.id == subscription_id)
            .ok_or_else(|| AppError::Subscription("订阅不存在".into()))?;
        if sub.url == "local://imported" {
            return Err(AppError::Subscription("本地导入配置无法远程刷新".into()));
        }
        (sub.name.clone(), sub.url.clone(), sub.auto_update_hours)
    };

    let raw = fetch_subscription_text(&url).await?;
    let parsed = parse_subscription_content(&raw, Some(&subscription_id))?;
    let node_count = parsed.nodes.len();
    let updated_at = Local::now().format("%Y-%m-%d %H:%M").to_string();
    let now_epoch = Utc::now().timestamp();

    {
        let mut p = state.persisted.lock().await;
        p.nodes
            .retain(|n| n.subscription_id.as_deref() != Some(subscription_id.as_str()));
        p.nodes.extend(parsed.nodes);
        if let Some(sub) = p.subscriptions.iter_mut().find(|s| s.id == subscription_id) {
            sub.format = parsed.format.clone();
            sub.raw_clash_yaml = parsed.raw_clash_yaml;
            sub.updated_at = Some(updated_at.clone());
            sub.last_updated_epoch = Some(now_epoch);
        }
        state.store.save(&p)?;
    }

    state
        .push_log(
            Some(&app),
            "INFO",
            "subscription",
            &format!("订阅「{}」已更新，共 {} 个节点", name, node_count),
        )
        .await;

    Ok(SubscriptionView {
        id: subscription_id,
        name,
        url_masked: mask_subscription_url(&url),
        format: format_label(&parsed.format),
        node_count,
        updated_at: Some(updated_at),
        auto_update_hours: auto_hours,
    })
}

#[tauri::command]
pub async fn delete_subscription(
    state: State<'_, AppState>,
    subscription_id: String,
) -> AppResult<()> {
    let mut p = state.persisted.lock().await;
    p.subscriptions.retain(|s| s.id != subscription_id);
    p.nodes
        .retain(|n| n.subscription_id.as_deref() != Some(subscription_id.as_str()));
    if let Some(selected) = &p.settings.selected_node_id {
        if !p.nodes.iter().any(|n| &n.id == selected) {
            p.settings.selected_node_id = p.nodes.first().map(|n| n.id.clone());
        }
    }
    state.store.save(&p)?;
    Ok(())
}

#[tauri::command]
pub async fn get_core_statuses(state: State<'_, AppState>) -> AppResult<Vec<CoreBinaryStatus>> {
    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    {
        let bin_dir = state.app_data_dir.join("cores");
        Ok(inspect_core_statuses(&bin_dir))
    }
    #[cfg(any(target_os = "android", target_os = "ios"))]
    {
        let _ = state;
        Ok(vec![])
    }
}

#[tauri::command]
pub async fn download_core(
    app: AppHandle,
    state: State<'_, AppState>,
    core: CoreType,
) -> AppResult<CoreBinaryStatus> {
    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    {
        let bin_dir = state.app_data_dir.join("cores");
        state
            .push_log(
                Some(&app),
                "INFO",
                "downloader",
                &format!("开始按需下载并校验 {:?} 内核...", core),
            )
            .await;
        let status = download_and_verify_core(&bin_dir, core).await?;
        state
            .push_log(
                Some(&app),
                "INFO",
                "downloader",
                &format!(
                    "{:?} 下载完成并通过 SHA256 校验（版本：{}）",
                    core,
                    status.version.as_deref().unwrap_or("latest")
                ),
            )
            .await;
        Ok(status)
    }
    #[cfg(any(target_os = "android", target_os = "ios"))]
    {
        let _ = (app, state, core);
        Err(AppError::Core("移动端使用内置原生 Libbox 扩展，无需下载桌面内核".into()))
    }
}

#[tauri::command]
pub async fn download_rulesets(
    app: AppHandle,
    state: State<'_, AppState>,
) -> AppResult<Vec<String>> {
    let ruleset_dir = state.app_data_dir.join("rulesets");
    std::fs::create_dir_all(&ruleset_dir)?;
    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    let files = download_binary_rulesets(&ruleset_dir).await?;
    #[cfg(any(target_os = "android", target_os = "ios"))]
    let files = {
        let client = reqwest::Client::builder()
            .user_agent("XCore/1.0")
            .timeout(Duration::from_secs(60))
            .build()?;
        let mut out = Vec::new();
        for (fname, url) in [
            (
                "geosite-cn.srs",
                "https://raw.githubusercontent.com/SagerNet/sing-geosite/rule-set/geosite-cn.srs",
            ),
            (
                "geoip-cn.srs",
                "https://raw.githubusercontent.com/SagerNet/sing-geoip/rule-set/geoip-cn.srs",
            ),
        ] {
            let bytes = client.get(url).send().await?.bytes().await?;
            std::fs::write(ruleset_dir.join(fname), &bytes)?;
            out.push(fname.to_string());
        }
        out
    };
    state
        .push_log(
            Some(&app),
            "INFO",
            "ruleset",
            &format!("规则集已更新：{}", files.join(", ")),
        )
        .await;
    Ok(files)
}

#[tauri::command]
pub async fn get_privilege_status() -> AppResult<PrivilegeStatus> {
    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    {
        Ok(check_privilege_status())
    }
    #[cfg(any(target_os = "android", target_os = "ios"))]
    {
        Ok(PrivilegeStatus {
            platform: AppState::platform_name().to_string(),
            tun_service_installed: true,
            tun_service_running: false,
            mechanism: "Native Mobile VPN".into(),
        })
    }
}

#[tauri::command]
pub async fn install_tun_privilege_service(
    state: State<'_, AppState>,
) -> AppResult<PrivilegeStatus> {
    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    {
        install_tun_service(&state.app_data_dir)
    }
    #[cfg(any(target_os = "android", target_os = "ios"))]
    {
        let _ = state;
        get_privilege_status().await
    }
}

#[tauri::command]
pub async fn get_recent_logs(state: State<'_, AppState>) -> AppResult<Vec<LogEntry>> {
    Ok(state.logs.lock().await.iter().cloned().collect())
}

#[tauri::command]
pub async fn clear_logs(state: State<'_, AppState>) -> AppResult<()> {
    state.logs.lock().await.clear();
    Ok(())
}
