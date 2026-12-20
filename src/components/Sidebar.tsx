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
    <aside className="hidden md:flex md:w-[228px] md:shrink-0 flex-col bg-canvas border-r border-black/[0.04] select-none">
      <div className="flex items-center justify-between px-5 h-14">
        <div className="flex items-center gap-2.5">
          <span
            className={`h-2 w-2 rounded-full transition-colors duration-150 ${
              connected ? "bg-status-connected" : "bg-status-idle"
            }`}
            aria-hidden="true"
          />
          <span className="text-[15px] font-semibold tracking-tight text-ink-primary">
            XCore
          </span>
        </div>
        <span className="text-[11px] font-mono text-ink-muted uppercase">
          {activeCore}
        </span>
      </div>

      <nav className="flex-1 px-3 py-2 space-y-0.5" aria-label="主导航">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelect(item.id)}
              className={`w-full flex items-center gap-2.5 px-3 min-h-[40px] rounded-xl text-[13px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black/20 ${
                isActive
                  ? "bg-white text-ink-primary font-medium shadow-pill"
                  : "text-ink-secondary font-normal hover:bg-black/[0.04] hover:text-ink-primary"
              }`}
              aria-current={isActive ? "page" : undefined}
            >
              <Icon
                size={17}
                strokeWidth={isActive ? 1.8 : 1.5}
                className="shrink-0"
                aria-hidden="true"
              />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="px-5 py-3.5 text-[11px] text-ink-muted flex items-center justify-between">
        <span>本地环回绑定</span>
        <span className="font-mono tabular-nums">127.0.0.1</span>
      </div>
    </aside>
  );
}