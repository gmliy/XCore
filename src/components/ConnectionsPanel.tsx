import { useCallback, useEffect, useRef, useState } from "react";
import { Pause, Play, RefreshCw, Search } from "lucide-react";
import { xcoreApi } from "../api/tauri";
import { formatBytes } from "../utils/format";
import type { ConnectionEntry } from "../types";

interface ConnectionsPanelProps {
  isMobile: boolean;
}

const POLL_INTERVAL_MS = 2000;

/**
 * Live connection log (desktop only): polls the local Clash API every 2s
 * while mounted. The panel lives inside the collapsed 高级设置 section, so
 * collapsing it or switching pages unmounts the component and stops polling.
 */
export function ConnectionsPanel({ isMobile }: ConnectionsPanelProps) {
  const [entries, setEntries] = useState<ConnectionEntry[]>([]);
  const [query, setQuery] = useState("");
  const [paused, setPaused] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const noticeTimer = useRef<number | null>(null);

  const refresh = useCallback(async () => {
    try {
      const list = await xcoreApi.getActiveConnections();
      setEntries(list);
    } catch {
      // Polling fails silently; the previous list stays on screen.
    }
  }, []);

  useEffect(() => {
    if (paused) return;
    refresh();
    const timer = window.setInterval(refresh, POLL_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [paused, refresh]);

  useEffect(() => {
    return () => {
      if (noticeTimer.current !== null) {
        window.clearTimeout(noticeTimer.current);
      }
    };
  }, []);

  async function handleQuickRule(host: string, action: "direct" | "proxy") {
    try {
      await xcoreApi.addQuickRule(host, action);
      setNotice(
        action === "direct"
          ? `已将 ${host} 加入直连规则`
          : `已将 ${host} 加入代理规则`
      );
    } catch (err) {
      setNotice(err instanceof Error ? err.message : String(err));
    }
    if (noticeTimer.current !== null) {
      window.clearTimeout(noticeTimer.current);
    }
    noticeTimer.current = window.setTimeout(() => setNotice(null), 2500);
  }

  if (isMobile) {
    return (
      <section className="rounded-2xl border border-black/[0.05] bg-surface shadow-card p-4 text-sm text-ink-muted">
        仅桌面端支持实时连接记录
      </section>
    );
  }

  const q = query.trim().toLowerCase();
  const filtered = q
    ? entries.filter((entry) =>
        entry.host.toLowerCase().includes(q)
      )
    : entries;

  return (
    <section className="rounded-2xl border border-black/[0.05] bg-surface shadow-card overflow-hidden">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 pt-3.5 pb-2.5">
        <h3 className="shrink-0 text-sm font-semibold text-ink-primary">
          连接记录
        </h3>
        <div className="flex items-center gap-2 min-w-0">
          <div className="relative flex-1 sm:flex-none sm:w-52 min-w-0">
            <Search
              size={14}
              strokeWidth={1.6}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索域名"
              aria-label="搜索域名"
              className="w-full h-8 pl-8 pr-3 rounded-xl bg-canvas text-[13px] text-ink-primary placeholder:text-ink-muted transition focus:outline-none focus:bg-white focus:ring-2 focus:ring-black/15"
            />
          </div>
          <button
            type="button"
            onClick={() => setPaused((v) => !v)}
            className="inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-black/[0.05] px-3 text-[12px] font-medium text-ink-primary transition duration-150 hover:bg-black/[0.08] active:scale-[0.98]"
          >
            {paused ? (
              <Play size={13} strokeWidth={1.8} aria-hidden="true" />
            ) : (
              <Pause size={13} strokeWidth={1.8} aria-hidden="true" />
            )}
            <span>{paused ? "继续" : "暂停"}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              void refresh();
            }}
            className="inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-black/[0.05] px-3 text-[12px] font-medium text-ink-primary transition duration-150 hover:bg-black/[0.08] active:scale-[0.98]"
          >
            <RefreshCw size={13} strokeWidth={1.8} aria-hidden="true" />
            <span>刷新</span>
          </button>
        </div>
      </div>

      {notice && (
        <p className="px-4 pb-2 text-xs text-ink-secondary" role="status">
          {notice}
        </p>
      )}

      <div className="max-h-[320px] overflow-y-auto border-t border-black/[0.06] divide-y divide-black/[0.06]">
        {filtered.length === 0 ? (
          <div className="px-4 py-6 text-center text-xs text-ink-muted">
            暂无活动连接
          </div>
        ) : (
          filtered.map((entry, idx) => {
            const hostLabel = entry.host
              ? entry.port > 0
                ? `${entry.host}:${entry.port}`
                : entry.host
              : "—";
            return (
              <div
                key={entry.id || `${entry.host}-${idx}`}
                className="flex items-center gap-2 px-4 py-2"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="truncate font-mono text-[13px] text-ink-primary">
                      {hostLabel}
                    </span>
                    <span className="shrink-0 rounded bg-black/[0.05] px-1 py-px text-[10px] font-medium text-ink-secondary">
                      {entry.network.toUpperCase()}
                    </span>
                  </div>
                  <div className="mt-0.5 flex items-center gap-2 text-[11px] text-ink-muted min-w-0">
                    <span className="truncate">
                      规则 {entry.rule || "—"}
                    </span>
                    <span className="shrink-0 max-w-[110px] truncate">
                      → {entry.outbound || "—"}
                    </span>
                    <span className="shrink-0 font-mono tabular-nums">
                      ↑{formatBytes(entry.upload_bytes)} ↓
                      {formatBytes(entry.download_bytes)}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={!entry.host}
                  onClick={() => handleQuickRule(entry.host, "direct")}
                  className="inline-flex h-7 shrink-0 items-center whitespace-nowrap rounded-full bg-black/[0.05] px-2.5 text-[12px] font-medium text-ink-primary transition duration-150 hover:bg-black/[0.08] active:scale-[0.98] disabled:opacity-40 disabled:active:scale-100"
                >
                  直连
                </button>
                <button
                  type="button"
                  disabled={!entry.host}
                  onClick={() => handleQuickRule(entry.host, "proxy")}
                  className="inline-flex h-7 shrink-0 items-center whitespace-nowrap rounded-full bg-black/[0.05] px-2.5 text-[12px] font-medium text-ink-primary transition duration-150 hover:bg-black/[0.08] active:scale-[0.98] disabled:opacity-40 disabled:active:scale-100"
                >
                  代理
                </button>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}