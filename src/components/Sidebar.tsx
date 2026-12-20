import {
  Activity,
  Cpu,
  Globe,
  Link2,
  ScrollText,
  SlidersHorizontal,
} from "lucide-react";

export type NavTab =
  | "dashboard"
  | "nodes"
  | "subscriptions"
  | "routing"
  | "cores"
  | "logs";

interface SidebarProps {
  activeTab: NavTab;
  onSelect: (tab: NavTab) => void;
  connected: boolean;
  activeCore: string;
}

const NAV_ITEMS: { id: NavTab; label: string; icon: typeof Activity }[] = [
  { id: "dashboard", label: "连接状态", icon: Activity },
  { id: "nodes", label: "节点列表", icon: Globe },
  { id: "subscriptions", label: "订阅管理", icon: Link2 },
  { id: "routing", label: "分流与 DNS", icon: SlidersHorizontal },
  { id: "cores", label: "内核引擎", icon: Cpu },
  { id: "logs", label: "运行日志", icon: ScrollText },
];

export function Sidebar({
  activeTab,
  onSelect,
  connected,
  activeCore,
}: SidebarProps) {
  return (
    <aside className="hidden md:flex md:w-[240px] md:shrink-0 flex-col border-r border-border bg-surface select-none">
      <div className="flex items-center justify-between px-5 h-14 border-b border-border bg-surface">
        <div className="flex items-center gap-2.5">
          <span
            className={`h-2.5 w-2.5 rounded-full transition-colors duration-150 ${
              connected ? "bg-status-connected" : "bg-status-idle"
            }`}
            aria-hidden="true"
          />
          <span className="text-[15px] font-semibold tracking-tight text-ink-primary">
            XCore
          </span>
        </div>
        <span className="text-xs font-mono text-ink-muted uppercase">
          {activeCore}
        </span>
      </div>

      <nav className="flex-1 px-3 py-3 space-y-1" aria-label="主导航">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelect(item.id)}
              className={`w-full flex items-center gap-3 px-3 min-h-[40px] rounded-lg text-sm transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                isActive
                  ? "bg-surface-subtle text-ink-primary font-semibold border border-border"
                  : "text-ink-secondary hover:bg-surface-subtle hover:text-ink-primary font-medium border border-transparent"
              }`}
              aria-current={isActive ? "page" : undefined}
            >
              <Icon
                size={18}
                strokeWidth={1.5}
                className="shrink-0"
                aria-hidden="true"
              />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="px-5 py-3 border-t border-border text-xs text-ink-muted flex items-center justify-between">
        <span>本地环回绑定</span>
        <span className="font-mono tabular-nums">127.0.0.1</span>
      </div>
    </aside>
  );
}
