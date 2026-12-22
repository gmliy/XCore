import { useMemo, useState } from "react";
import { Check, ChevronDown, Gauge, Search } from "lucide-react";
import { CountryFlag } from "./CountryFlag";
import { ProtocolTag, protocolLabel } from "./ProtocolTag";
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
export function latencyColor(ms: number | null): string {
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
      {/* 标题与「测速」同一行：移动端不再单独占一整行，首屏让位给节点列表 */}
      <div className="flex items-center justify-between gap-3">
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
          className="inline-flex h-9 md:h-8 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-black/[0.05] px-3.5 text-[13px] font-medium text-ink-primary transition duration-150 hover:bg-black/[0.08] active:scale-[0.98] disabled:opacity-40 disabled:active:scale-100"
        >
          <Gauge size={14} strokeWidth={1.6} aria-hidden="true" />
          <span>{testingAll ? "测速中…" : "测速"}</span>
        </button>
      </div>

      {/* 搜索与协议筛选并排同一行：约 62% / 38%，min-w-0 防 375px 横向溢出 */}
      <div className="flex items-center gap-2">
        <div className="relative min-w-0 flex-[62]">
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
            placeholder="搜索节点"
            aria-label="搜索节点"
            className="w-full h-10 md:h-8 pl-10 pr-3 rounded-xl bg-white border border-black/[0.06] shadow-[0_1px_2px_rgba(0,0,0,0.03)] text-sm text-ink-primary placeholder:text-ink-muted transition focus:outline-none focus:ring-2 focus:ring-black/15"
          />
        </div>

        <div className="relative min-w-0 flex-[38]">
          <select
            value={protocolFilter}
            onChange={(e) => setProtocolFilter(e.target.value)}
            aria-label="按协议筛选"
            className="w-full h-10 md:h-8 pl-3 pr-7 rounded-xl bg-white border border-black/[0.06] shadow-[0_1px_2px_rgba(0,0,0,0.03)] text-[13px] text-ink-primary appearance-none transition focus:outline-none focus:ring-2 focus:ring-black/15"
          >
            {protocols.map((p) => (
              <option key={p} value={p}>
                {p === "all" ? "全部协议" : protocolLabel(p)}
              </option>
            ))}
          </select>
          <ChevronDown
            size={16}
            strokeWidth={1.6}
            className="absolute right-2 top-1/2 -translate-y-1/2 text-ink-muted pointer-events-none"
            aria-hidden="true"
          />
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-black/[0.05] bg-surface shadow-card p-8 text-center text-sm text-ink-muted">
          {nodes.length === 0
            ? "暂无节点，请前往“订阅”导入订阅链接或配置文本。"
            : "未找到匹配条件的节点。"}
        </div>
      ) : (
        <div className="rounded-2xl border border-black/[0.05] bg-surface shadow-card divide-y divide-black/[0.06] overflow-hidden">
          {filtered.map((node) => {
            const selected = node.id === activeNodeId;
            return (
              <div
                key={node.id}
                className={`flex items-center gap-2 px-3.5 sm:px-4 py-2.5 transition-colors duration-150 ${
                  selected ? "bg-black/[0.025]" : "hover:bg-black/[0.02]"
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectNode(node.id)}
                  aria-pressed={selected}
                  className="flex min-h-[40px] min-w-0 flex-1 items-center gap-2.5 rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black/20"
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

                  <CountryFlag
                    code={node.country_code}
                    className="h-3 w-[18px]"
                  />

                  {/* 移动端（<md）：节点名独占第一行（占满剩余宽度，不再被协议标签挤断），
                      完整协议标签紧凑地排在名字正下方第二行；
                      桌面端（>=md）：容器 display:contents 让名字与协议标签回到同一行，
                      保持清爽单行排布（协议标签始终只渲染一个，避免重复文本） */}
                  <span className="flex min-w-0 flex-1 flex-col gap-1 md:contents">
                    <span className="min-w-0 truncate text-sm font-medium text-ink-primary md:flex-1">
                      {node.name}
                    </span>
                    <ProtocolTag
                      protocol={node.protocol}
                      className="self-start md:self-auto"
                    />
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => onTestSingle(node.id)}
                  title="测试 TCP 延迟"
                  className={`shrink-0 h-8 min-w-[64px] px-2 text-right font-mono text-[13px] tabular-nums rounded-lg transition-colors hover:bg-black/[0.04] ${latencyColor(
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