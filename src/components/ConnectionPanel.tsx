import { ChevronRight, Network, Shield } from "lucide-react";
import { CountryFlag } from "./CountryFlag";
import { ProtocolTag } from "./ProtocolTag";
import { ToggleSwitch } from "./ToggleSwitch";
import { latencyColor } from "./NodeList";
import type {
  ProxyMode,
  ProxyNode,
  RuntimeStatus,
  TrafficStats,
} from "../types";

interface ConnectionPanelProps {
  status: RuntimeStatus;
  nodes: ProxyNode[];
  isMobile: boolean;
  busy: boolean;
  traffic: TrafficStats | null;
  onToggleConnect: () => void;
  onModeChange: (mode: ProxyMode) => void;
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
  { value: "rule", label: "规则" },
  { value: "global", label: "全局" },
  { value: "direct", label: "直连" },
];

function formatUptime(secs: number): string {
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(
    s
  ).padStart(2, "0")}`;
}

function HeroMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 rounded-xl bg-canvas px-3 py-2.5">
      <div className="text-[11px] text-ink-muted">{label}</div>
      <div className="mt-0.5 truncate font-mono text-[14px] font-semibold text-ink-primary tabular-nums">
        {value}
      </div>
    </div>
  );
}

interface ToggleRowProps {
  icon: typeof Network;
  title: string;
  desc: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
}

function ToggleRow({
  icon: Icon,
  title,
  desc,
  checked,
  disabled,
  onChange,
}: ToggleRowProps) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl bg-canvas px-4 py-2.5">
      <div className="flex items-center gap-3 min-w-0">
        <Icon
          size={17}
          strokeWidth={1.6}
          className="text-ink-secondary shrink-0"
          aria-hidden="true"
        />
        <div className="min-w-0">
          <div className="text-sm font-medium text-ink-primary">{title}</div>
          <div className="text-xs text-ink-muted">{desc}</div>
        </div>
      </div>
      <ToggleSwitch
        checked={checked}
        disabled={disabled}
        onChange={onChange}
        label={title}
      />
    </div>
  );
}

export function ConnectionPanel({
  status,
  nodes,
  isMobile,
  busy,
  traffic,
  onToggleConnect,
  onModeChange,
  onToggleSystemProxy,
  onToggleTun,
  onNavigateNodes,
}: ConnectionPanelProps) {
  const activeNode = nodes.find((n) => n.id === status.active_node_id) ?? null;
  const activeLatency = activeNode?.latency_ms ?? null;

  return (
    <div className="space-y-4">
      {/* Hero status card */}
      <section className="rounded-2xl border border-black/[0.05] bg-surface shadow-card p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 sm:gap-6">
          <h1 className="text-[22px] sm:text-[26px] leading-tight font-semibold tracking-tight text-ink-primary">
            {status.connected ? "已连接" : "未连接"}
          </h1>

          <button
            type="button"
            disabled={busy}
            onClick={onToggleConnect}
            className={`inline-flex h-[42px] md:h-9 w-full sm:w-auto shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full px-6 md:px-4 text-sm md:text-[13px] font-medium transition duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black/25 focus-visible:ring-offset-2 disabled:opacity-40 disabled:active:scale-100 ${
              status.connected
                ? "bg-black/[0.05] text-ink-primary hover:bg-black/[0.08]"
                : "bg-accent text-white hover:bg-accent-hover"
            }`}
          >
            {status.connected && (
              <span
                className="h-1.5 w-1.5 rounded-full bg-status-connected"
                aria-hidden="true"
              />
            )}
            <span>
              {busy
                ? status.connected
                  ? "断开中…"
                  : "连接中…"
                : status.connected
                ? "断开"
                : "连接"}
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

        {/* Current node row — tap to manage nodes */}
        <button
          type="button"
          onClick={onNavigateNodes}
          className="mt-4 flex w-full items-center gap-2.5 rounded-xl bg-canvas px-3.5 py-2.5 text-left transition-colors hover:bg-black/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black/20"
        >
          <CountryFlag code={activeNode?.country_code} className="h-3 w-[18px]" />
          <span className="min-w-0 flex-1 truncate text-sm font-medium text-ink-primary">
            {activeNode ? activeNode.name : "未选择节点"}
          </span>
          {activeNode && <ProtocolTag protocol={activeNode.protocol} />}
          {activeLatency !== null && (
            <span
              className={`shrink-0 font-mono text-xs tabular-nums ${latencyColor(
                activeLatency
              )}`}
            >
              {activeLatency} ms
            </span>
          )}
          <ChevronRight
            size={15}
            strokeWidth={1.8}
            className="shrink-0 text-ink-muted"
            aria-hidden="true"
          />
        </button>

        {/* Download / upload speed + uptime */}
        <div className="mt-2.5 grid grid-cols-3 gap-2.5">
          <HeroMetric
            label="下载"
            value={formatSpeed(traffic?.down_speed ?? 0)}
          />
          <HeroMetric label="上传" value={formatSpeed(traffic?.up_speed ?? 0)} />
          <HeroMetric
            label="时长"
            value={
              status.connected ? formatUptime(status.uptime_secs) : "00:00:00"
            }
          />
        </div>
      </section>

      {/* Proxy mode segmented control */}
      <section className="rounded-2xl border border-black/[0.05] bg-surface shadow-card p-3">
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
                className={`h-9 md:h-8 whitespace-nowrap rounded-lg px-2 text-[13px] transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black/20 ${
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

      {/* Desktop-only: system proxy / TUN toggles */}
      {!isMobile && (
        <section className="rounded-2xl border border-black/[0.05] bg-surface shadow-card p-3 space-y-2.5">
          <ToggleRow
            icon={Network}
            title="系统代理"
            desc="接管浏览器与系统流量"
            checked={status.system_proxy_enabled}
            disabled={busy}
            onChange={onToggleSystemProxy}
          />
          <ToggleRow
            icon={Shield}
            title="TUN 模式"
            desc="接管全部应用流量"
            checked={status.tun_enabled}
            disabled={busy}
            onChange={onToggleTun}
          />
        </section>
      )}
    </div>
  );
}