import { Activity, Globe, Link2, Settings } from "lucide-react";

export type NavTab = "dashboard" | "nodes" | "subscriptions" | "settings";

interface SidebarProps {
  activeTab: NavTab;
  onSelect: (tab: NavTab) => void;
  connected: boolean;
}

const NAV_ITEMS: { id: NavTab; label: string; icon: typeof Activity }[] = [
  { id: "dashboard", label: "连接", icon: Activity },
  { id: "nodes", label: "节点", icon: Globe },
  { id: "subscriptions", label: "订阅", icon: Link2 },
  { id: "settings", label: "设置", icon: Settings },
];

export function Sidebar({ activeTab, onSelect, connected }: SidebarProps) {
  return (
    <aside className="hidden md:flex md:w-[228px] md:shrink-0 flex-col bg-canvas border-r border-black/[0.04] select-none">
      <div className="flex items-center gap-2.5 px-5 h-12">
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

      <nav className="flex-1 px-3 py-2 space-y-0.5" aria-label="主导航">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          // 高亮唯一性：激活态完全由 activeTab 推导（单项比较），
          // 切换页面后旧激活项立即回落到透明底，不会残留上一个菜单的白底。
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelect(item.id)}
              className={`w-full flex items-center gap-2.5 px-3 h-8 rounded-full text-[13px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black/20 ${
                isActive
                  ? // 当前激活项：纯白胶囊 + 微阴影 + 粗体黑字，切换页面后高亮唯一且明确
                    "bg-white text-[#1D1D1F] font-semibold shadow-sm"
                  : // 未选中项：透明底 + 中灰字（悬停仅浅灰，绝不使用白底）
                    "bg-transparent text-[#6E6E73] font-normal hover:bg-black/[0.04]"
              }`}
              aria-current={isActive ? "page" : undefined}
            >
              <Icon
                size={16}
                strokeWidth={isActive ? 1.8 : 1.5}
                className="shrink-0"
                aria-hidden="true"
              />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
    </aside>
  );
}