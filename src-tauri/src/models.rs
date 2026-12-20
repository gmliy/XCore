use serde::{Deserialize, Serialize};
use std::collections::HashMap;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum CoreType {
    SingBox,
    Mihomo,
    Xray,
}

impl CoreType {
    pub fn as_str(&self) -> &'static str {
        match self {
            CoreType::SingBox => "singbox",
            CoreType::Mihomo => "mihomo",
            CoreType::Xray => "xray",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum CoreSelectionMode {
    Auto,
    SingBox,
    Mihomo,
    Xray,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ProxyMode {
    Rule,
    Global,
    Direct,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum SourceFormat {
    Singbox,
    Clash,
    Uri,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RealityConfig {
    pub public_key: String,
    pub short_id: String,
    pub spider_x: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProxyNode {
    pub id: String,
    pub name: String,
    pub protocol: String,
    pub server: String,
    pub port: u16,
    #[serde(skip_serializing)]
    pub uuid: Option<String>,
    #[serde(skip_serializing)]
    pub password: Option<String>,
    pub cipher: Option<String>,
    pub flow: Option<String>,
    pub transport: Option<String>,
    pub transport_path: Option<String>,
    pub transport_host: Option<String>,
    pub transport_mode: Option<String>,
    pub service_name: Option<String>,
    pub tls: Option<String>,
    pub sni: Option<String>,
    pub fingerprint: Option<String>,
    pub alpn: Vec<String>,
    pub allow_insecure: bool,
    pub reality: Option<RealityConfig>,
    pub obfs: Option<String>,
    #[serde(skip_serializing)]
    pub obfs_password: Option<String>,
    pub congestion_control: Option<String>,
    pub snell_version: Option<u8>,
    pub extra: HashMap<String, serde_json::Value>,
    pub subscription_id: Option<String>,
    pub source_format: SourceFormat,
    pub latency_ms: Option<u32>,
    /// ISO 3166-1 alpha-2 country code (e.g. "HK", "JP") resolved from the
    /// node name keywords or, as a fallback, an async IP-geolocation lookup.
    /// Optional so older persisted states keep deserializing.
    #[serde(default)]
    pub country_code: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StoredSubscription {
    pub id: String,
    pub name: String,
    pub url: String,
    pub format: SourceFormat,
    pub raw_clash_yaml: Option<String>,
    pub updated_at: Option<String>,
    #[serde(default)]
    pub last_updated_epoch: Option<i64>,
    pub auto_update_hours: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SubscriptionView {
    pub id: String,
    pub name: String,
    pub url_masked: String,
    pub format: String,
    pub node_count: usize,
    pub updated_at: Option<String>,
    pub auto_update_hours: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AppSettings {
    pub core_selection: CoreSelectionMode,
    pub proxy_mode: ProxyMode,
    pub selected_node_id: Option<String>,
    pub system_proxy_enabled: bool,
    pub tun_enabled: bool,
    pub ipv6_enabled: bool,
    pub fakeip_enabled: bool,
    pub cn_dns: String,
    pub remote_dns: String,
    pub mixed_port: u16,
    /// User-defined domains/CIDRs forced to go direct (takes precedence
    /// over the built-in geo routing in every core).
    #[serde(default)]
    pub direct_rules: Vec<String>,
    /// User-defined domains/CIDRs forced through the proxy outbound.
    #[serde(default)]
    pub proxy_rules: Vec<String>,
    /// Android package names excluded from the VPN tunnel (per-app bypass).
    #[serde(default)]
    pub bypass_apps: Vec<String>,
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            core_selection: CoreSelectionMode::Auto,
            proxy_mode: ProxyMode::Rule,
            selected_node_id: None,
            system_proxy_enabled: false,
            tun_enabled: false,
            ipv6_enabled: true,
            fakeip_enabled: true,
            cn_dns: "https://223.5.5.5/dns-query".to_string(),
            remote_dns: "https://1.1.1.1/dns-query".to_string(),
            mixed_port: 7890,
            direct_rules: Vec::new(),
            proxy_rules: Vec::new(),
            bypass_apps: Vec::new(),
        }
    }
}

/// Live traffic counters sourced from the desktop Clash API (`/traffic`).
/// Speeds are bytes per second; session totals accumulate per connection
/// session. All-zero means "no data yet" - never synthetic values.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct TrafficStats {
    pub up_speed: u64,
    pub down_speed: u64,
    pub session_up: u64,
    pub session_down: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct UpdateInfo {
    pub current_version: String,
    pub latest_version: String,
    pub update_available: bool,
    pub release_url: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BackupExport {
    pub path: String,
    pub bytes: usize,
    pub subscriptions: usize,
    pub nodes: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BackupSummary {
    pub subscriptions: usize,
    pub nodes: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CoreBinaryStatus {
    pub core: CoreType,
    pub installed: bool,
    pub version: Option<String>,
    pub sha256_verified: bool,
    pub path_hint: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RuntimeStatus {
    pub connected: bool,
    pub active_core: CoreType,
    pub resolved_core: CoreType,
    pub proxy_mode: ProxyMode,
    pub active_node_id: Option<String>,
    pub active_node_name: Option<String>,
    pub system_proxy_enabled: bool,
    pub tun_enabled: bool,
    pub mixed_port: u16,
    pub clash_api_port: Option<u16>,
    pub uptime_secs: u64,
    pub platform: String,
    pub is_mobile: bool,
    pub network_type: String,
    pub last_error: Option<String>,
}

/// One live connection reported by the local Clash API (`GET /connections`).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConnectionEntry {
    pub id: String,
    pub host: String,
    pub port: u16,
    /// "tcp" or "udp".
    pub network: String,
    /// Name of the rule this connection matched.
    pub rule: String,
    /// Final outbound / proxy chain tail (e.g. "PROXY", "DIRECT").
    pub outbound: String,
    pub upload_bytes: u64,
    pub download_bytes: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LogEntry {
    pub timestamp: String,
    pub level: String,
    pub source: String,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PrivilegeStatus {
    pub platform: String,
    pub tun_service_installed: bool,
    pub tun_service_running: bool,
    pub mechanism: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LatencyResult {
    pub node_id: String,
    pub latency_ms: Option<u32>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct PersistedState {
    pub settings: AppSettings,
    pub subscriptions: Vec<StoredSubscription>,
    pub nodes: Vec<ProxyNode>,
}
