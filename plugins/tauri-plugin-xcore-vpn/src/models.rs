use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VpnStartArgs {
    pub config_json: String,
    pub core_name: String,
    pub ipv6_enabled: bool,
    pub memory_limit_mb: u32,
    /// Android package names excluded from the VPN tunnel (per-app bypass).
    /// Serialized as `bypassApps`; consumed by `XCoreVpnService` via
    /// `VpnService.Builder.addDisallowedApplication`. iOS ignores this field
    /// (per-app VPN exclusion is not available on iOS PacketTunnel).
    #[serde(default)]
    pub bypass_apps: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VpnStatus {
    pub connected: bool,
    pub core_name: String,
    pub network_type: String,
}
