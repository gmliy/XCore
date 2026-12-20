export type CoreType = "singbox" | "mihomo" | "xray";
export type CoreSelectionMode = "auto" | CoreType;
export type ProxyMode = "rule" | "global" | "direct";
export type PlatformKind = "macos" | "windows" | "android" | "ios" | "linux";

export interface ProxyNode {
  id: string;
  name: string;
  protocol: string;
  server: string;
  port: number;
  transport: string | null;
  tls: string | null;
  subscription_id: string | null;
  source_format: "singbox" | "clash" | "uri";
  latency_ms: number | null;
  /** ISO 3166-1 alpha-2 country code, resolved by name keywords or IP geolocation. */
  country_code?: string | null;
}

export interface SubscriptionItem {
  id: string;
  name: string;
  url_masked: string;
  format: string;
  node_count: number;
  updated_at: string | null;
  auto_update_hours: number;
}

export interface AppSettings {
  core_selection: CoreSelectionMode;
  proxy_mode: ProxyMode;
  selected_node_id: string | null;
  system_proxy_enabled: boolean;
  tun_enabled: boolean;
  ipv6_enabled: boolean;
  fakeip_enabled: boolean;
  cn_dns: string;
  remote_dns: string;
  mixed_port: number;
  direct_rules: string[];
  proxy_rules: string[];
  bypass_apps: string[];
}

export interface ConnectionEntry {
  id: string;
  host: string;
  port: number;
  network: string;
  rule: string;
  outbound: string;
  upload_bytes: number;
  download_bytes: number;
}

export interface TrafficStats {
  up_speed: number;
  down_speed: number;
  session_up: number;
  session_down: number;
}

export interface UpdateInfo {
  current_version: string;
  latest_version: string;
  update_available: boolean;
  release_url: string;
}

export interface BackupExport {
  path: string;
  bytes: number;
  subscriptions: number;
  nodes: number;
}

export interface BackupSummary {
  subscriptions: number;
  nodes: number;
}

export interface CoreBinaryStatus {
  core: CoreType;
  installed: boolean;
  version: string | null;
  sha256_verified: boolean;
  path_hint: string;
}

export interface RuntimeStatus {
  connected: boolean;
  active_core: CoreType;
  resolved_core: CoreType;
  proxy_mode: ProxyMode;
  active_node_id: string | null;
  active_node_name: string | null;
  system_proxy_enabled: boolean;
  tun_enabled: boolean;
  mixed_port: number;
  clash_api_port: number | null;
  uptime_secs: number;
  platform: PlatformKind;
  is_mobile: boolean;
  network_type: string;
  last_error: string | null;
}

export interface LogEntry {
  timestamp: string;
  level: "INFO" | "WARN" | "ERROR";
  source: string;
  message: string;
}

export interface PrivilegeStatus {
  platform: PlatformKind;
  tun_service_installed: boolean;
  tun_service_running: boolean;
  mechanism: string;
}

export interface LatencyResult {
  node_id: string;
  latency_ms: number | null;
}
