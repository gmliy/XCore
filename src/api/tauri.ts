import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import type {
  AppSettings,
  BackupExport,
  BackupSummary,
  ConnectionEntry,
  CoreBinaryStatus,
  CoreSelectionMode,
  CoreType,
  LatencyResult,
  LogEntry,
  PrivilegeStatus,
  ProxyMode,
  ProxyNode,
  RuntimeStatus,
  SubscriptionItem,
  TrafficStats,
  UpdateInfo,
} from "../types";

export const xcoreApi = {
  getRuntimeStatus: (): Promise<RuntimeStatus> =>
    invoke<RuntimeStatus>("get_runtime_status"),

  getSettings: (): Promise<AppSettings> => invoke<AppSettings>("get_settings"),

  updateSettings: (settings: AppSettings): Promise<AppSettings> =>
    invoke<AppSettings>("update_settings", { settings }),

  listNodes: (): Promise<ProxyNode[]> => invoke<ProxyNode[]>("list_nodes"),

  selectNode: (nodeId: string): Promise<RuntimeStatus> =>
    invoke<RuntimeStatus>("select_node", { nodeId }),

  testNodeLatency: (nodeId: string): Promise<LatencyResult> =>
    invoke<LatencyResult>("test_node_latency", { nodeId }),

  testAllLatencies: (): Promise<LatencyResult[]> =>
    invoke<LatencyResult[]>("test_all_latencies"),

  getActiveConnections: (): Promise<ConnectionEntry[]> =>
    invoke<ConnectionEntry[]>("get_active_connections"),

  addQuickRule: (host: string, action: "direct" | "proxy"): Promise<void> =>
    invoke<void>("add_quick_rule", { host, action }),

  connectProxy: (): Promise<RuntimeStatus> =>
    invoke<RuntimeStatus>("connect_proxy"),

  disconnectProxy: (): Promise<RuntimeStatus> =>
    invoke<RuntimeStatus>("disconnect_proxy"),

  setProxyMode: (mode: ProxyMode): Promise<RuntimeStatus> =>
    invoke<RuntimeStatus>("set_proxy_mode", { mode }),

  setCoreSelection: (selection: CoreSelectionMode): Promise<RuntimeStatus> =>
    invoke<RuntimeStatus>("set_core_selection", { selection }),

  toggleSystemProxy: (enabled: boolean): Promise<RuntimeStatus> =>
    invoke<RuntimeStatus>("toggle_system_proxy", { enabled }),

  toggleTunMode: (enabled: boolean): Promise<RuntimeStatus> =>
    invoke<RuntimeStatus>("toggle_tun_mode", { enabled }),

  listSubscriptions: (): Promise<SubscriptionItem[]> =>
    invoke<SubscriptionItem[]>("list_subscriptions"),

  addSubscription: (
    name: string,
    url: string,
    autoUpdateHours: number
  ): Promise<SubscriptionItem> =>
    invoke<SubscriptionItem>("add_subscription", {
      name,
      url,
      autoUpdateHours,
    }),

  refreshSubscription: (subscriptionId: string): Promise<SubscriptionItem> =>
    invoke<SubscriptionItem>("refresh_subscription", { subscriptionId }),

  deleteSubscription: (subscriptionId: string): Promise<void> =>
    invoke<void>("delete_subscription", { subscriptionId }),

  importRawConfig: (name: string, content: string): Promise<SubscriptionItem> =>
    invoke<SubscriptionItem>("import_raw_config", { name, content }),

  getCoreStatuses: (): Promise<CoreBinaryStatus[]> =>
    invoke<CoreBinaryStatus[]>("get_core_statuses"),

  downloadCore: (core: CoreType): Promise<CoreBinaryStatus> =>
    invoke<CoreBinaryStatus>("download_core", { core }),

  downloadRulesets: (): Promise<string[]> =>
    invoke<string[]>("download_rulesets"),

  getPrivilegeStatus: (): Promise<PrivilegeStatus> =>
    invoke<PrivilegeStatus>("get_privilege_status"),

  installTunPrivilegeService: (): Promise<PrivilegeStatus> =>
    invoke<PrivilegeStatus>("install_tun_privilege_service"),

  getRecentLogs: (): Promise<LogEntry[]> => invoke<LogEntry[]>("get_recent_logs"),

  clearLogs: (): Promise<void> => invoke<void>("clear_logs"),

  getTraffic: (): Promise<TrafficStats> => invoke<TrafficStats>("get_traffic"),

  getAppVersion: (): Promise<string> => invoke<string>("get_app_version"),

  checkForUpdates: (): Promise<UpdateInfo> =>
    invoke<UpdateInfo>("check_for_updates"),

  exportConfigBackup: (path?: string): Promise<BackupExport> =>
    invoke<BackupExport>("export_config_backup", { path: path ?? null }),

  importConfigBackup: (path: string): Promise<BackupSummary> =>
    invoke<BackupSummary>("import_config_backup", { path }),

  onLogEvent: (cb: (entry: LogEntry) => void): Promise<UnlistenFn> =>
    listen<LogEntry>("xcore://log", (event) => cb(event.payload)),

  onStatusEvent: (cb: (status: RuntimeStatus) => void): Promise<UnlistenFn> =>
    listen<RuntimeStatus>("xcore://status", (event) => cb(event.payload)),

  onTrafficEvent: (cb: (traffic: TrafficStats) => void): Promise<UnlistenFn> =>
    listen<TrafficStats>("xcore://traffic", (event) => cb(event.payload)),
};
