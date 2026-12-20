import { useMemo, useState } from "react";
import { Check, ChevronDown, Gauge, Search } from "lucide-react";
import type { ProxyNode } from "../types";

interface NodeListProps {
  nodes: ProxyNode[];
  activeNodeId: string | null;
  testingAll: boolean;
  onSelectNode: (nodeId: string) => void;
  onTestSingle: (nodeId: string) => void;
  onTestAll: () => void;
}

/** Restrained semantic color, only for latency numbers. */
function latencyColor(ms: number | null): string {
  if (ms === null) return "text-ink-muted";
  if (ms < 100) return "text-[#248A3D]";
  if (ms <= 200) return "text-[#C76B00]";
  return "text-[#D70015]";
}

export function NodeList({
  nodes,
  activeNodeId,
  testingAll,
  onSelectNode,
  onTestSingle,
  onTestAll,
}: NodeListProps) {
  const [query, setQuery] = useState("");
  const [protocolFilter, setProtocolFilter] = useState<string>("all");

  const protocols = useMemo(() => {
    const set = new Set<string>();
    nodes.forEach((n) => set.add(n.protocol));
    return ["all", ...Array.from(set).sort()];
  }, [nodes]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return nodes.filter((n) => {
      if (protocolFilter !== "all" && n.protocol !== protocolFilter) {
        return false;
      }
      if (!q) return true;
      return (
        n.name.toLowerCase().includes(q) ||
        n.protocol.toLowerCase().includes(q) ||
        n.server.toLowerCase().includes(q)
      );
    });
  }, [nodes, query, protocolFilter]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[17px] font-semibold tracking-tight text-ink-primary">
            节点列表
          </h2>
          <p className="text-xs text-ink-muted tabular-nums">
            共 {nodes.length} 个可用节点
          </p>
        </div>

        <button
          type="button"
          disabled={testingAll || nodes.length === 0}
          onClick={onTestAll}
          className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-black/[0.05] px-4 text-[13px] font-medium text-ink-primary transition duration-150 hover:bg-black/[0.08] active:scale-[0.98] disabled:opacity-40 disabled:active:scale-100"
        >
          <Gauge size={15} strokeWidth={1.6} aria-hidden="true" />
          <span>{testingAll ? "测速中..." : "全部延迟测试"}</span>
        </button>
      </div>

      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1 min-w-0">
          <Search
            size={16}
            strokeWidth={1.6}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-muted pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索节点名称、协议或域名"
            aria-label="搜索节点"
            className="w-full min-h-[44px] pl-10 pr-3 rounded-xl bg-canvas text-sm text-ink-primary placeholder:text-ink-muted transition focus:outline-none focus:bg-white focus:ring-2 focus:ring-black/15"
          />
        </div>

        <div className="relative shrink-0">
          <select
            value={protocolFilter}
            onChange={(e) => setProtocolFilter(e.target.value)}
            aria-label="按协议筛选"
            className="w-full sm:w-auto min-h-[44px] pl-3.5 pr-9 rounded-xl bg-canvas text-sm text-ink-primary appearance-none transition focus:outline-none focus:bg-white focus:ring-2 focus:ring-black/15"
          >
            {protocols.map((p) => (
              <option key={p} value={p}>
                {p === "all" ? "全部协议" : p.toUpperCase()}
              </option>
            ))}
          </select>
          <ChevronDown
            size={16}
            strokeWidth={1.6}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted pointer-events-none"
            aria-hidden="true"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-black/[0.05] bg-surface shadow-card p-8 text-center text-sm text-ink-muted">
          {nodes.length === 0
            ? "暂无节点，请前往“订阅管理”导入订阅链接或配置文本。"
            : "未找到匹配条件的节点。"}
        </div>
      ) : (
        <div className="rounded-2xl border border-black/[0.05] bg-surface shadow-card divide-y divide-black/[0.06] overflow-hidden">
          {filtered.map((node) => {
            const selected = node.id === activeNodeId;
            return (
              <div
                key={node.id}
                className={`flex items-center justify-between gap-2 sm:gap-3 px-3.5 sm:px-4 py-3 transition-colors duration-150 ${
                  selected ? "bg-black/[0.025]" : "hover:bg-black/[0.02]"
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectNode(node.id)}
                  aria-pressed={selected}
                  className="flex min-h-[44px] min-w-0 flex-1 items-center gap-3 rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black/20"
                >
                  <span
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full transition-colors duration-150 ${
                      selected
                        ? "bg-accent text-white"
                        : "bg-white ring-1 ring-inset ring-black/15"
                    }`}
                  >
                    {selected && (
                      <Check size={12} strokeWidth={2.5} aria-hidden="true" />
                    )}
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium text-ink-primary truncate">
                      {node.name}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-ink-muted">
                      <span className="font-mono uppercase">
                        {node.protocol}
                      </span>
                      {node.transport && (
                        <span className="font-mono">{node.transport}</span>
                      )}
                      {node.tls && (
                        <span className="font-mono">{node.tls}</span>
                      )}
                      <span className="truncate font-mono">
                        {node.server}:{node.port}
                      </span>
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => onTestSingle(node.id)}
                  title="测试 TCP 延迟"
                  className={`shrink-0 min-h-[44px] min-w-[72px] px-2 text-right font-mono text-[13px] tabular-nums rounded-lg transition-colors hover:bg-black/[0.04] ${latencyColor(
                    node.latency_ms
                  )}`}
                >
                  {node.latency_ms !== null ? `${node.latency_ms} ms` : "测速"}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}