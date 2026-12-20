import { useCallback, useEffect, useState } from "react";
import { AlertCircle, X } from "lucide-react";
import { xcoreApi } from "./api/tauri";
import { BottomNav } from "./components/BottomNav";
import { ConnectionPanel } from "./components/ConnectionPanel";
import { CoreManagerView } from "./components/CoreManagerView";
import { LogsView } from "./components/LogsView";
import { NodeList } from "./components/NodeList";
import { RoutingView } from "./components/RoutingView";
import { Sidebar, type NavTab } from "./components/Sidebar";
import { SubscriptionView } from "./components/SubscriptionView";
import { usePlatform } from "./hooks/usePlatform";
import type {
  AppSettings,
  CoreBinaryStatus,
  CoreSelectionMode,
  CoreType,
  LogEntry,
  PrivilegeStatus,
  ProxyMode,
  ProxyNode,
  RuntimeStatus,
  SubscriptionItem,
  TrafficStats,
} from "./types";

const INITIAL_STATUS: RuntimeStatus = {
  connected: false,
  active_core: "singbox",
  resolved_core: "singbox",
  proxy_mode: "rule",
  active_node_id: null,
  active_node_name: null,
  system_proxy_enabled: false,
  tun_enabled: false,
  mixed_port: 7890,
  clash_api_port: null,
  uptime_secs: 0,
  platform: "macos",
  is_mobile: false,
  network_type: "wifi",
  last_error: null,
};

const INITIAL_SETTINGS: AppSettings = {
  core_selection: "auto",
  proxy_mode: "rule",
  selected_node_id: null,
  system_proxy_enabled: false,
  tun_enabled: false,
  ipv6_enabled: true,
  fakeip_enabled: true,
  cn_dns: "https://223.5.5.5/dns-query",
  remote_dns: "https://1.1.1.1/dns-query",
  mixed_port: 7890,
  direct_rules: [],
  proxy_rules: [],
  bypass_apps: [],
};

function formatError(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

export default function App() {
  const { isMobileOs } = usePlatform();
  const [activeTab, setActiveTab] = useState<NavTab>("dashboard");
  const [status, setStatus] = useState<RuntimeStatus>(INITIAL_STATUS);
  const [settings, setSettings] = useState<AppSettings>(INITIAL_SETTINGS);
  const [nodes, setNodes] = useState<ProxyNode[]>([]);
  const [subscriptions, setSubscriptions] = useState<SubscriptionItem[]>([]);
  const [cores, setCores] = useState<CoreBinaryStatus[]>([]);
  const [privilege, setPrivilege] = useState<PrivilegeStatus | null>(null);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [testingAll, setTestingAll] = useState(false);
  const [busyCore, setBusyCore] = useState<CoreType | null>(null);
  const [busyPrivilege, setBusyPrivilege] = useState(false);
  const [traffic, setTraffic] = useState<TrafficStats | null>(null);

  const isMobile = status.is_mobile || isMobileOs;

  const reportError = useCallback((err: unknown) => {
    const message = formatError(err);
    setActionError(message);
    setStatus((prev) => ({ ...prev, last_error: message }));
  }, []);

  const hydrate = useCallback(async () => {
    const [rt, cfg, nodeList, subList, recentLogs] = await Promise.all([
      xcoreApi.getRuntimeStatus(),
      xcoreApi.getSettings(),
      xcoreApi.listNodes(),
      xcoreApi.listSubscriptions(),
      xcoreApi.getRecentLogs(),
    ]);
    setStatus(rt);
    setSettings(cfg);
    setNodes(nodeList);
    setSubscriptions(subList);
    setLogs(recentLogs);

    if (!rt.is_mobile) {
      const [coreList, priv] = await Promise.all([
        xcoreApi.getCoreStatuses(),
        xcoreApi.getPrivilegeStatus(),
      ]);
      setCores(coreList);
      setPrivilege(priv);
    }
  }, []);

  useEffect(() => {
    hydrate().catch(reportError);
  }, [hydrate, reportError]);

  useEffect(() => {
    let unlistenLog: (() => void) | undefined;
    let unlistenStatus: (() => void) | undefined;
    let unlistenTraffic: (() => void) | undefined;

    xcoreApi
      .onLogEvent((entry) => {
        setLogs((prev) => [...prev.slice(-299), entry]);
      })
      .then((fn) => {
        unlistenLog = fn;
      })
      .catch(() => {});

    xcoreApi
      .onStatusEvent((rt) => {
        setStatus(rt);
      })
      .then((fn) => {
        unlistenStatus = fn;
      })
      .catch(() => {});

    xcoreApi
      .onTrafficEvent((next) => {
        setTraffic(next);
      })
      .then((fn) => {
        unlistenTraffic = fn;
      })
      .catch(() => {});

    // Initial traffic snapshot (null-tolerant: backends without the command
    // simply leave the counters at their zero default).
    xcoreApi
      .getTraffic()
      .then((snapshot) => {
        if (snapshot) setTraffic(snapshot);
      })
      .catch(() => {});

    const timer = window.setInterval(() => {
      xcoreApi
        .getRuntimeStatus()
        .then(setStatus)
        .catch(() => {});
    }, 5000);

    return () => {
      window.clearInterval(timer);
      unlistenLog?.();
      unlistenStatus?.();
      unlistenTraffic?.();
    };
  }, []);

  async function handleToggleConnect() {
    setActionError(null);
    setBusy(true);
    try {
      const next = status.connected
        ? await xcoreApi.disconnectProxy()
        : await xcoreApi.connectProxy();
      setStatus(next);
    } catch (err) {
      reportError(err);
    } finally {
      setBusy(false);
    }
  }

  async function handleModeChange(mode: ProxyMode) {
    setActionError(null);
    setBusy(true);
    try {
      const next = await xcoreApi.setProxyMode(mode);
      setStatus(next);
      setSettings((prev) => ({ ...prev, proxy_mode: mode }));
    } catch (err) {
      reportError(err);
    } finally {
      setBusy(false);
    }
  }

  async function handleCoreChange(selection: CoreSelectionMode) {
    setActionError(null);
    setBusy(true);
    try {
      const next = await xcoreApi.setCoreSelection(selection);
      setStatus(next);
      setSettings((prev) => ({ ...prev, core_selection: selection }));
    } catch (err) {
      reportError(err);
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleSystemProxy(enabled: boolean) {
    setActionError(null);
    setBusy(true);
    try {
      const next = await xcoreApi.toggleSystemProxy(enabled);
      setStatus(next);
      setSettings((prev) => ({ ...prev, system_proxy_enabled: enabled }));
    } catch (err) {
      reportError(err);
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleTun(enabled: boolean) {
    setActionError(null);
    setBusy(true);
    try {
      const next = await xcoreApi.toggleTunMode(enabled);
      setStatus(next);
      setSettings((prev) => ({ ...prev, tun_enabled: enabled }));
    } catch (err) {
      reportError(err);
    } finally {
      setBusy(false);
    }
  }

  async function handleSelectNode(nodeId: string) {
    setActionError(null);
    setBusy(true);
    try {
      const next = await xcoreApi.selectNode(nodeId);
      setStatus(next);
      setSettings((prev) => ({ ...prev, selected_node_id: nodeId }));
    } catch (err) {
      reportError(err);
    } finally {
      setBusy(false);
    }
  }

  async function handleTestSingle(nodeId: string) {
    setActionError(null);
    try {
      const res = await xcoreApi.testNodeLatency(nodeId);
      setNodes((prev) =>
        prev.map((n) =>
          n.id === res.node_id ? { ...n, latency_ms: res.latency_ms } : n
        )
      );
    } catch (err) {
      reportError(err);
    }
  }

  async function handleTestAll() {
    setActionError(null);
    setTestingAll(true);
    try {
      const results = await xcoreApi.testAllLatencies();
      const map = new Map(results.map((r) => [r.node_id, r.latency_ms]));
      setNodes((prev) =>
        prev.map((n) =>
          map.has(n.id) ? { ...n, latency_ms: map.get(n.id) ?? null } : n
        )
      );
    } catch (err) {
      reportError(err);
    } finally {
      setTestingAll(false);
    }
  }

  async function handleAddSubscription(
    name: string,
    url: string,
    autoUpdateHours: number
  ) {
    setActionError(null);
    setBusy(true);
    try {
      await xcoreApi.addSubscription(name, url, autoUpdateHours);
      await hydrate();
    } finally {
      setBusy(false);
    }
  }

  async function handleImportRaw(name: string, content: string) {
    setActionError(null);
    setBusy(true);
    try {
      await xcoreApi.importRawConfig(name, content);
      await hydrate();
    } finally {
      setBusy(false);
    }
  }

  async function handleRefreshSubscription(id: string) {
    setActionError(null);
    setBusy(true);
    try {
      await xcoreApi.refreshSubscription(id);
      await hydrate();
    } catch (err) {
      reportError(err);
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteSubscription(id: string) {
    setActionError(null);
    setBusy(true);
    try {
      await xcoreApi.deleteSubscription(id);
      await hydrate();
    } catch (err) {
      reportError(err);
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveSettings(nextSettings: AppSettings) {
    setActionError(null);
    setBusy(true);
    try {
      const saved = await xcoreApi.updateSettings(nextSettings);
      setSettings(saved);
    } catch (err) {
      reportError(err);
    } finally {
      setBusy(false);
    }
  }

  async function handleDownloadRulesets() {
    setActionError(null);
    setBusy(true);
    try {
      await xcoreApi.downloadRulesets();
    } catch (err) {
      reportError(err);
    } finally {
      setBusy(false);
    }
  }

  async function handleDownloadCore(core: CoreType) {
    setActionError(null);
    setBusyCore(core);
    try {
      const updated = await xcoreApi.downloadCore(core);
      setCores((prev) =>
        prev.map((item) => (item.core === updated.core ? updated : item))
      );
    } catch (err) {
      reportError(err);
    } finally {
      setBusyCore(null);
    }
  }

  async function handleInstallPrivilege() {
    setActionError(null);
    setBusyPrivilege(true);
    try {
      const updated = await xcoreApi.installTunPrivilegeService();
      setPrivilege(updated);
    } catch (err) {
      reportError(err);
    } finally {
      setBusyPrivilege(false);
    }
  }

  async function handleClearLogs() {
    setActionError(null);
    try {
      await xcoreApi.clearLogs();
      setLogs([]);
    } catch (err) {
      reportError(err);
    }
  }

  return (
    <div className="min-h-[100dvh] flex flex-col md:flex-row bg-canvas text-ink-primary overflow-x-hidden">
      <Sidebar
        activeTab={activeTab}
        onSelect={setActiveTab}
        connected={status.connected}
        activeCore={status.active_core}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <header className="md:hidden sticky top-0 z-20 flex items-center justify-between px-4 h-12 bg-white/85 backdrop-blur-xl border-b border-black/[0.06] safe-top">
          <div className="flex items-center gap-2">
            <span
              className={`h-2 w-2 rounded-full ${
                status.connected ? "bg-status-connected" : "bg-status-idle"
              }`}
              aria-hidden="true"
            />
            <span className="text-[15px] font-semibold tracking-tight text-ink-primary">
              XCore
            </span>
          </div>
          <span className="text-[11px] font-mono text-ink-muted uppercase">
            {status.active_core}
          </span>
        </header>

        <main className="flex-1 w-full max-w-[1120px] mx-auto px-4 py-5 md:px-8 md:py-7 pb-24 md:pb-10">
          {actionError && (
            <div
              role="alert"
              className="mb-4 flex items-center justify-between gap-3 rounded-2xl border border-black/[0.05] bg-surface shadow-card px-3.5 py-2.5 text-sm text-ink-primary"
            >
              <div className="flex items-center gap-2 min-w-0">
                <AlertCircle
                  size={16}
                  strokeWidth={1.5}
                  className="shrink-0 text-ink-secondary"
                  aria-hidden="true"
                />
                <span className="break-words">{actionError}</span>
              </div>
              <button
                type="button"
                onClick={() => setActionError(null)}
                aria-label="关闭错误提示"
                className="inline-flex min-h-[44px] min-w-[44px] shrink-0 -my-2 -mr-2 items-center justify-center rounded-full text-ink-secondary transition-colors hover:bg-black/[0.05] hover:text-ink-primary"
              >
                <X size={16} strokeWidth={1.5} aria-hidden="true" />
              </button>
            </div>
          )}

          {activeTab === "dashboard" && (
            <ConnectionPanel
              status={status}
              settings={settings}
              isMobile={isMobile}
              busy={busy}
              traffic={traffic}
              onToggleConnect={handleToggleConnect}
              onModeChange={handleModeChange}
              onCoreChange={handleCoreChange}
              onToggleSystemProxy={handleToggleSystemProxy}
              onToggleTun={handleToggleTun}
              onNavigateNodes={() => setActiveTab("nodes")}
            />
          )}

          {activeTab === "nodes" && (
            <NodeList
              nodes={nodes}
              activeNodeId={status.active_node_id}
              testingAll={testingAll}
              onSelectNode={handleSelectNode}
              onTestSingle={handleTestSingle}
              onTestAll={handleTestAll}
            />
          )}

          {activeTab === "subscriptions" && (
            <SubscriptionView
              subscriptions={subscriptions}
              busy={busy}
              onAddSubscription={handleAddSubscription}
              onImportRaw={handleImportRaw}
              onRefresh={handleRefreshSubscription}
              onDelete={handleDeleteSubscription}
            />
          )}

          {activeTab === "routing" && (
            <RoutingView
              settings={settings}
              busy={busy}
              platform={status.platform}
              onSaveSettings={handleSaveSettings}
              onDownloadRulesets={handleDownloadRulesets}
              onBackupImported={hydrate}
            />
          )}

          {activeTab === "cores" && !isMobile && (
            <CoreManagerView
              cores={cores}
              privilege={privilege}
              busyCore={busyCore}
              busyPrivilege={busyPrivilege}
              onDownloadCore={handleDownloadCore}
              onInstallPrivilege={handleInstallPrivilege}
            />
          )}

          {activeTab === "logs" && (
            <LogsView logs={logs} onClear={handleClearLogs} />
          )}
        </main>
      </div>

      <BottomNav activeTab={activeTab} onSelect={setActiveTab} />
    </div>
  );
}
