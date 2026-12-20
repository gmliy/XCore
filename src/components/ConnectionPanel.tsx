import {
  Cpu,
  Globe,
  Network,
  Power,
  Shield,
  SlidersHorizontal,
} from "lucide-react";
import { ToggleSwitch } from "./ToggleSwitch";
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

function HeroMetric({
  label,
  value,
  mono = true,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="min-w-0 rounded-xl bg-canvas px-3.5 py-3">
      <div className="text-[11px] text-ink-muted">{label}</div>
      <div
        className={`mt-0.5 truncate text-[15px] font-semibold text-ink-primary tabular-nums ${
          mono ? "font-mono" : ""
        }`}
      >
        {value}
      </div>
    </div>
  );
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
      {/* Hero status card */}
      <section className="rounded-2xl border border-black/[0.05] bg-surface shadow-card p-5 sm:p-7">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 sm:gap-6">
          <div className="space-y-1.5 min-w-0">
            <div className="flex items-center gap-2.5">
              <span
                className={`h-2.5 w-2.5 rounded-full shrink-0 ${
                  status.connected ? "bg-status-connected" : "bg-status-idle"
                }`}
                aria-hidden="true"
              />
              <h1 className="text-[22px] sm:text-[26px] leading-tight font-semibold tracking-tight text-ink-primary">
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
                ? `当前节点 · ${status.active_node_name}`
                : "尚未选择节点，请先添加订阅并选择出口节点"}
            </p>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={onToggleConnect}
            className="inline-flex min-h-[48px] w-full shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-accent px-7 text-[15px] font-medium text-white transition duration-150 hover:bg-accent-hover active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black/25 focus-visible:ring-offset-2 disabled:opacity-40 disabled:active:scale-100 sm:w-auto sm:min-w-[148px]"
          >
            <Power size={18} strokeWidth={1.8} aria-hidden="true" />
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
            className="mt-4 rounded-xl bg-canvas px-3.5 py-2.5 text-sm text-ink-primary"
          >
            {status.last_error}
          </div>
        )}

        <div className="mt-6 grid grid-cols-2 md:grid-cols-4 gap-2.5">
          <HeroMetric label="运行内核" value={status.active_core} />
          <HeroMetric
            label="连接时长"
            value={status.connected ? formatUptime(status.uptime_secs) : "00:00:00"}
          />
          <HeroMetric label="下载速度" value={formatSpeed(traffic?.down_speed ?? 0)} />
          <HeroMetric label="上传速度" value={formatSpeed(traffic?.up_speed ?? 0)} />
        </div>

        <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl bg-canvas px-3.5 py-2.5 text-xs">
          <span className="text-ink-secondary">
            本次流量{" "}
            <span className="font-mono text-ink-primary tabular-nums">
              ↓{formatBytes(traffic?.session_down ?? 0)} ↑
              {formatBytes(traffic?.session_up ?? 0)}
            </span>
          </span>
          <span className="text-ink-muted tabular-nums">
            {isMobile
              ? status.network_type
              : `本地监听 127.0.0.1:${status.mixed_port}`}
          </span>
          <span className="sm:ml-auto text-ink-muted">
            {status.clash_api_port
              ? "Clash API 实时统计"
              : "当前内核无流量接口"}
          </span>
        </div>
      </section>

      {/* Proxy mode segmented control */}
      <section className="rounded-2xl border border-black/[0.05] bg-surface shadow-card p-4 sm:p-5 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-ink-primary">
            <SlidersHorizontal
              size={17}
              strokeWidth={1.6}
              className="text-ink-secondary"
              aria-hidden="true"
            />
            <span>分流模式</span>
          </div>
          <button
            type="button"
            onClick={onNavigateNodes}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap min-h-[40px] rounded-full px-3 text-[13px] font-medium text-ink-secondary transition-colors hover:bg-black/[0.05] hover:text-ink-primary"
          >
            <Globe size={15} strokeWidth={1.6} aria-hidden="true" />
            <span>切换节点</span>
          </button>
        </div>

        <div
          className="grid grid-cols-3 gap-1 rounded-xl bg-track/80 p-1"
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
                className={`min-h-[40px] whitespace-nowrap rounded-lg px-2 text-[13px] transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black/20 ${
                  active
                    ? "bg-white text-ink-primary font-medium shadow-seg"
                    : "text-ink-secondary font-normal hover:text-ink-primary"
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* Desktop-only: core selector + system proxy / TUN toggles */}
      {!isMobile && (
        <section className="rounded-2xl border border-black/[0.05] bg-surface shadow-card p-4 sm:p-5 space-y-5">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-ink-primary">
                <Cpu
                  size={17}
                  strokeWidth={1.6}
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

            <div
              className="grid grid-cols-2 gap-1 rounded-xl bg-track/80 p-1 sm:grid-cols-4"
              role="radiogroup"
              aria-label="内核选择器"
            >
              {CORE_OPTIONS.map((option) => {
                const active = settings.core_selection === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    disabled={busy}
                    onClick={() => onCoreChange(option.value)}
                    className={`min-h-[40px] whitespace-nowrap rounded-lg px-2 text-[13px] transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black/20 ${
                      active
                        ? "bg-white text-ink-primary font-medium shadow-seg"
                        : "text-ink-secondary font-normal hover:text-ink-primary"
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-4 border-t border-black/[0.06]">
            <div className="flex items-center justify-between gap-3 rounded-xl bg-canvas px-4 py-3">
              <div className="flex items-center gap-3 min-w-0">
                <Network
                  size={18}
                  strokeWidth={1.6}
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
              <ToggleSwitch
                checked={status.system_proxy_enabled}
                disabled={busy}
                onChange={onToggleSystemProxy}
                label="系统代理"
              />
            </div>

            <div className="flex items-center justify-between gap-3 rounded-xl bg-canvas px-4 py-3">
              <div className="flex items-center gap-3 min-w-0">
                <Shield
                  size={18}
                  strokeWidth={1.6}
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
              <ToggleSwitch
                checked={status.tun_enabled}
                disabled={busy}
                onChange={onToggleTun}
                label="TUN 虚拟网卡"
              />
            </div>
          </div>
        </section>
      )}
    </div>
  );
}