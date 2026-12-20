import {
  ArrowUpDown,
  Cpu,
  Globe,
  Network,
  Power,
  Shield,
  SlidersHorizontal,
} from "lucide-react";
import type {
  AppSettings,
  CoreSelectionMode,
  ProxyMode,
  RuntimeStatus,
  TrafficStats,
} from "../types";

interface ConnectionPanelProps {
  status: RuntimeStatus;
  settings: AppSettings;
  isMobile: boolean;
  busy: boolean;
  traffic: TrafficStats | null;
  onToggleConnect: () => void;
  onModeChange: (mode: ProxyMode) => void;
  onCoreChange: (selection: CoreSelectionMode) => void;
  onToggleSystemProxy: (enabled: boolean) => void;
  onToggleTun: (enabled: boolean) => void;
  onNavigateNodes: () => void;
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value >= 100 || unit === 0 ? Math.round(value) : value.toFixed(1)} ${units[unit]}`;
}

function formatSpeed(bytesPerSecond: number): string {
  return `${formatBytes(bytesPerSecond)}/s`;
}

const MODE_OPTIONS: { value: ProxyMode; label: string }[] = [
  { value: "rule", label: "规则分流" },
  { value: "global", label: "全局代理" },
  { value: "direct", label: "直连模式" },
];

const CORE_OPTIONS: { value: CoreSelectionMode; label: string }[] = [
  { value: "auto", label: "自动选核" },
  { value: "singbox", label: "sing-box" },
  { value: "mihomo", label: "Mihomo" },
  { value: "xray", label: "Xray-core" },
];

function formatUptime(secs: number): string {
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(
    s
  ).padStart(2, "0")}`;
}

export function ConnectionPanel({
  status,
  settings,
  isMobile,
  busy,
  traffic,
  onToggleConnect,
  onModeChange,
  onCoreChange,
  onToggleSystemProxy,
  onToggleTun,
  onNavigateNodes,
}: ConnectionPanelProps) {
  return (
    <div className="space-y-4">
      <section className="rounded-xl border border-border bg-surface p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2">
              <span
                className={`h-2.5 w-2.5 rounded-full shrink-0 ${
                  status.connected ? "bg-status-connected" : "bg-status-idle"
                }`}
                aria-hidden="true"
              />
              <h1 className="text-lg font-semibold text-ink-primary">
                {status.connected
                  ? isMobile
                    ? "VPN 已连接"
                    : "代理运行中"
                  : isMobile
                  ? "VPN 未连接"
                  : "代理已停止"}
              </h1>
            </div>
            <p className="text-sm text-ink-secondary truncate">
              {status.active_node_name
                ? `当前节点：${status.active_node_name}`
                : "尚未选择节点，请先添加订阅并选择出口节点"}
            </p>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={onToggleConnect}
            className="inline-flex min-h-[44px] w-full shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-accent px-5 text-sm font-medium text-white transition-colors duration-150 hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 disabled:opacity-50 sm:w-auto sm:min-w-[136px]"
          >
            <Power size={18} strokeWidth={1.5} aria-hidden="true" />
            <span>
              {busy
                ? "处理中..."
                : status.connected
                ? isMobile
                  ? "断开 VPN"
                  : "停止连接"
                : isMobile
                ? "开启 VPN"
                : "启动连接"}
            </span>
          </button>
        </div>

        {status.last_error && (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-border bg-surface-subtle px-3.5 py-2.5 text-sm text-ink-primary"
          >
            {status.last_error}
          </div>
        )}

        <div className="mt-5 grid grid-cols-2 md:grid-cols-4 gap-3 pt-4 border-t border-border">
          <div className="min-w-0 rounded-lg border border-border bg-surface-subtle px-3 py-2.5">
            <div className="text-xs text-ink-muted">运行内核</div>
            <div className="mt-0.5 text-sm font-semibold text-ink-primary font-mono">
              {status.active_core}
            </div>
          </div>
          <div className="min-w-0 rounded-lg border border-border bg-surface-subtle px-3 py-2.5">
            <div className="text-xs text-ink-muted">连接时长</div>
            <div className="mt-0.5 text-sm font-semibold text-ink-primary font-mono tabular-nums">
              {status.connected ? formatUptime(status.uptime_secs) : "00:00:00"}
            </div>
          </div>
          <div className="min-w-0 rounded-lg border border-border bg-surface-subtle px-3 py-2.5">
            <div className="text-xs text-ink-muted">
              {isMobile ? "网络状态" : "本地监听"}
            </div>
            <div className="mt-0.5 text-sm font-semibold text-ink-primary font-mono tabular-nums">
              {isMobile
                ? status.network_type
                : `127.0.0.1:${status.mixed_port}`}
            </div>
          </div>
          <div className="min-w-0 rounded-lg border border-border bg-surface-subtle px-3 py-2.5">
            <div className="text-xs text-ink-muted">分流模式</div>
            <div className="mt-0.5 text-sm font-semibold text-ink-primary">
              {MODE_OPTIONS.find((m) => m.value === status.proxy_mode)?.label ??
                status.proxy_mode}
            </div>
          </div>
        </div>
      </section>

      {!isMobile && (
        <section className="rounded-xl border border-border bg-surface p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-ink-primary">
              <ArrowUpDown
                size={18}
                strokeWidth={1.5}
                className="text-ink-secondary"
                aria-hidden="true"
              />
              <span>实时流量</span>
            </div>
            <span className="text-xs text-ink-muted">
              {status.clash_api_port
                ? "Clash API 实时统计"
                : "当前内核无流量接口"}
            </span>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2">
            <div className="min-w-0 rounded-lg border border-border bg-surface-subtle px-3 py-2.5">
              <div className="text-xs text-ink-muted">下载速度</div>
              <div className="mt-0.5 truncate font-mono text-sm font-semibold text-ink-primary tabular-nums">
                {formatSpeed(traffic?.down_speed ?? 0)}
              </div>
            </div>
            <div className="min-w-0 rounded-lg border border-border bg-surface-subtle px-3 py-2.5">
              <div className="text-xs text-ink-muted">上传速度</div>
              <div className="mt-0.5 truncate font-mono text-sm font-semibold text-ink-primary tabular-nums">
                {formatSpeed(traffic?.up_speed ?? 0)}
              </div>
            </div>
            <div className="min-w-0 rounded-lg border border-border bg-surface-subtle px-3 py-2.5">
              <div className="text-xs text-ink-muted">本次流量</div>
              <div className="mt-0.5 truncate font-mono text-sm font-semibold text-ink-primary tabular-nums">
                ↓{formatBytes(traffic?.session_down ?? 0)} ↑
                {formatBytes(traffic?.session_up ?? 0)}
              </div>
            </div>
          </div>
        </section>
      )}

      <section className="space-y-4 rounded-xl border border-border bg-surface p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-ink-primary">
            <SlidersHorizontal
              size={18}
              strokeWidth={1.5}
              className="text-ink-secondary"
              aria-hidden="true"
            />
            <span>分流模式</span>
          </div>
          <button
            type="button"
            onClick={onNavigateNodes}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap min-h-[44px] rounded-lg px-2 text-sm font-medium text-ink-primary hover:bg-surface-subtle sm:min-h-[40px]"
          >
            <Globe size={16} strokeWidth={1.5} aria-hidden="true" />
            <span>切换节点</span>
          </button>
        </div>

        <div
          className="grid grid-cols-3 gap-1 rounded-lg bg-surface-subtle p-1"
          role="radiogroup"
          aria-label="分流模式"
        >
          {MODE_OPTIONS.map((option) => {
            const active = status.proxy_mode === option.value;
            return (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={active}
                disabled={busy}
                onClick={() => onModeChange(option.value)}
                className={`min-h-[40px] whitespace-nowrap rounded-md border px-2 text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                  active
                    ? "border-border bg-surface text-ink-primary shadow-sm"
                    : "border-transparent text-ink-secondary hover:text-ink-primary"
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      </section>

      {!isMobile && (
        <section className="space-y-5 rounded-xl border border-border bg-surface p-4 sm:p-5">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-ink-primary">
                <Cpu
                  size={18}
                  strokeWidth={1.5}
                  className="text-ink-secondary"
                  aria-hidden="true"
                />
                <span>内核选择器</span>
              </div>
              <span className="text-xs text-ink-muted">
                当前调度结果：
                <span className="font-mono text-ink-primary">
                  {status.resolved_core}
                </span>
              </span>
            </div>

            <div className="grid grid-cols-2 gap-1 rounded-lg bg-surface-subtle p-1 sm:grid-cols-4">
              {CORE_OPTIONS.map((option) => {
                const active = settings.core_selection === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    disabled={busy}
                    onClick={() => onCoreChange(option.value)}
                    className={`min-h-[40px] whitespace-nowrap rounded-md border px-2 text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                      active
                        ? "border-border bg-surface text-ink-primary shadow-sm"
                        : "border-transparent text-ink-secondary hover:text-ink-primary"
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-4 border-t border-border">
            <div className="flex items-center justify-between rounded-lg border border-border bg-surface-subtle px-4 py-3">
              <div className="flex items-center gap-3 min-w-0">
                <Network
                  size={18}
                  strokeWidth={1.5}
                  className="text-ink-secondary shrink-0"
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <div className="text-sm font-medium text-ink-primary">
                    系统代理
                  </div>
                  <div className="text-xs text-ink-muted">
                    配置 127.0.0.1 HTTP/SOCKS5，退出自动恢复
                  </div>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={status.system_proxy_enabled}
                disabled={busy}
                onClick={() => onToggleSystemProxy(!status.system_proxy_enabled)}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                  status.system_proxy_enabled
                    ? "bg-accent border-accent"
                    : "bg-border-strong border-border-strong"
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 rounded-full bg-white transition-transform duration-150 ${
                    status.system_proxy_enabled
                      ? "translate-x-5"
                      : "translate-x-1"
                  }`}
                />
              </button>
            </div>

            <div className="flex items-center justify-between rounded-lg border border-border bg-surface-subtle px-4 py-3">
              <div className="flex items-center gap-3 min-w-0">
                <Shield
                  size={18}
                  strokeWidth={1.5}
                  className="text-ink-secondary shrink-0"
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <div className="text-sm font-medium text-ink-primary">
                    TUN 虚拟网卡
                  </div>
                  <div className="text-xs text-ink-muted">
                    接管全局 TCP/UDP 流量与双栈路由
                  </div>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={status.tun_enabled}
                disabled={busy}
                onClick={() => onToggleTun(!status.tun_enabled)}
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                  status.tun_enabled
                    ? "bg-accent border-accent"
                    : "bg-border-strong border-border-strong"
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 rounded-full bg-white transition-transform duration-150 ${
                    status.tun_enabled ? "translate-x-5" : "translate-x-1"
                  }`}
                />
              </button>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
