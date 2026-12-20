import {
  Activity,
  Globe,
  Link2,
  ScrollText,
  SlidersHorizontal,
} from "lucide-react";
import type { NavTab } from "./Sidebar";

interface BottomNavProps {
  activeTab: NavTab;
  onSelect: (tab: NavTab) => void;
}

const MOBILE_ITEMS: { id: NavTab; label: string; icon: typeof Activity }[] = [
  { id: "dashboard", label: "连接", icon: Activity },
  { id: "nodes", label: "节点", icon: Globe },
  { id: "subscriptions", label: "订阅", icon: Link2 },
  { id: "routing", label: "分流", icon: SlidersHorizontal },
  { id: "logs", label: "日志", icon: ScrollText },
];

export function BottomNav({ activeTab, onSelect }: BottomNavProps) {
  return (
    <nav
      className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/85 backdrop-blur-xl border-t border-black/[0.06] safe-bottom"
      aria-label="底部导航"
    >
      <div className="grid grid-cols-5">
        {MOBILE_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelect(item.id)}
              className={`flex flex-col items-center justify-center min-h-[52px] min-w-[44px] py-1.5 gap-1 text-[11px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-black/20 ${
                isActive
                  ? "text-ink-primary font-semibold"
                  : "text-ink-muted font-medium"
              }`}
              aria-current={isActive ? "page" : undefined}
            >
              <Icon
                size={19}
                strokeWidth={isActive ? 1.9 : 1.5}
                aria-hidden="true"
              />
              <span className="whitespace-nowrap">{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}