import { useMemo, useState } from "react";
import { Check, Gauge, Search } from "lucide-react";
import type { ProxyNode } from "../types";

interface NodeListProps {
  nodes: ProxyNode[];
  activeNodeId: string | null;
  testingAll: boolean;
  onSelectNode: (nodeId: string) => void;
  onTestSingle: (nodeId: string) => void;
  onTestAll: () => void;
}

function latencyColor(ms: number | null): string {
  if (ms === null) return "text-ink-muted";
  if (ms < 100) return "text-green-600";
  if (ms <= 200) return "text-amber-600";
  return "text-red-600";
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
        <div>
          <h2 className="text-base font-semibold text-ink-primary">节点列表</h2>
          <p className="text-xs text-ink-muted tabular-nums">
            共 {nodes.length} 个可用节点
          </p>
        </div>

        <button
          type="button"
          disabled={testingAll || nodes.length === 0}
          onClick={onTestAll}
          className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-border bg-surface px-4 text-sm font-medium text-ink-primary hover:bg-surface-subtle disabled:opacity-50"
        >
          <Gauge size={16} strokeWidth={1.5} aria-hidden="true" />
          <span>{testingAll ? "测速中..." : "全部延迟测试"}</span>
        </button>
      </div>

      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search
            size={16}
            strokeWidth={1.5}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索节点名称、协议或域名"
            aria-label="搜索节点"
            className="w-full min-h-[44px] pl-9 pr-3 rounded-lg border border-border bg-surface text-ink-primary placeholder:text-ink-muted focus:outline-none focus:border-accent"
          />
        </div>

        <select
          value={protocolFilter}
          onChange={(e) => setProtocolFilter(e.target.value)}
          aria-label="按协议筛选"
          className="min-h-[44px] px-3 rounded-lg border border-border bg-surface text-ink-primary focus:outline-none focus:border-accent"
        >
          {protocols.map((p) => (
            <option key={p} value={p}>
              {p === "all" ? "全部协议" : p.toUpperCase()}
            </option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-border bg-surface-subtle p-8 text-center text-sm text-ink-muted">
          {nodes.length === 0
            ? "暂无节点，请前往“订阅管理”导入订阅链接或配置文本。"
            : "未找到匹配条件的节点。"}
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map((node) => {
            const selected = node.id === activeNodeId;
            return (
              <div
                key={node.id}
                className={`flex items-center justify-between gap-2 rounded-xl border-[1.5px] bg-surface px-3 py-3 transition-colors duration-150 sm:gap-3 sm:px-4 ${
                  selected
                    ? "border-accent"
                    : "border-border hover:bg-surface-hover"
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectNode(node.id)}
                  aria-pressed={selected}
                  className="flex min-h-[44px] min-w-0 flex-1 items-center gap-3 rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  <span
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                      selected
                        ? "border-accent bg-accent text-white"
                        : "border-border-strong bg-surface"
                    }`}
                  >
                    {selected && <Check size={12} strokeWidth={2} aria-hidden="true" />}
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
                  className={`shrink-0 min-h-[44px] min-w-[72px] px-2 text-right font-mono text-sm tabular-nums rounded-lg hover:bg-surface-hover ${latencyColor(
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
