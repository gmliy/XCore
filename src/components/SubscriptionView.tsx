import { useState, type FormEvent } from "react";
import { FileCode2, Plus, RefreshCw, Trash2 } from "lucide-react";
import type { SubscriptionItem } from "../types";

interface SubscriptionViewProps {
  subscriptions: SubscriptionItem[];
  busy: boolean;
  onAddSubscription: (
    name: string,
    url: string,
    autoUpdateHours: number
  ) => Promise<void>;
  onImportRaw: (name: string, content: string) => Promise<void>;
  onRefresh: (id: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

export function SubscriptionView({
  subscriptions,
  busy,
  onAddSubscription,
  onImportRaw,
  onRefresh,
  onDelete,
}: SubscriptionViewProps) {
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [autoHours, setAutoHours] = useState(24);
  const [rawMode, setRawMode] = useState(false);
  const [rawContent, setRawContent] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError("请输入订阅名称。");
      return;
    }

    try {
      if (rawMode) {
        if (!rawContent.trim()) {
          setError("请粘贴 sing-box JSON、Clash YAML 或节点 URI 文本。");
          return;
        }
        await onImportRaw(trimmedName, rawContent.trim());
        setRawContent("");
      } else {
        if (!url.trim().startsWith("http://") && !url.trim().startsWith("https://")) {
          setError("订阅链接必须以 http:// 或 https:// 开头。");
          return;
        }
        await onAddSubscription(trimmedName, url.trim(), autoHours);
        setUrl("");
      }
      setName("");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-ink-primary">订阅管理</h2>
          <p className="text-xs text-ink-muted">
            支持 sing-box JSON、Clash/Mihomo YAML 与 Base64 通用节点 URI
          </p>
        </div>

        <button
          type="button"
          onClick={() => setRawMode((v) => !v)}
          aria-label={rawMode ? "切换链接导入" : "导入文本配置"}
          className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-border bg-surface px-3 text-sm font-medium text-ink-primary hover:bg-surface-subtle"
        >
          <FileCode2 size={16} strokeWidth={1.5} aria-hidden="true" />
          <span>{rawMode ? "链接导入" : "文本导入"}</span>
        </button>
      </div>

      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-border bg-surface p-4 space-y-3"
      >
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2">
            <label
              htmlFor="sub-name"
              className="block text-xs font-medium text-ink-secondary mb-1"
            >
              名称
            </label>
            <input
              id="sub-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="例如：主用机场或自建节点"
              className="w-full min-h-[44px] px-3 rounded-lg border border-border bg-surface text-ink-primary focus:outline-none focus:border-accent"
            />
          </div>

          {!rawMode && (
            <div>
              <label
                htmlFor="sub-interval"
                className="block text-xs font-medium text-ink-secondary mb-1"
              >
                自动更新周期（小时）
              </label>
              <input
                id="sub-interval"
                type="number"
                min={0}
                max={720}
                value={autoHours}
                onChange={(e) => setAutoHours(Number(e.target.value) || 0)}
                className="w-full min-h-[44px] px-3 rounded-lg border border-border bg-surface text-ink-primary font-mono tabular-nums focus:outline-none focus:border-accent"
              />
            </div>
          )}
        </div>

        {rawMode ? (
          <div>
            <label
              htmlFor="sub-raw"
              className="block text-xs font-medium text-ink-secondary mb-1"
            >
              配置内容（sing-box JSON / Clash YAML / 节点 URI / Base64）
            </label>
            <textarea
              id="sub-raw"
              rows={5}
              value={rawContent}
              onChange={(e) => setRawContent(e.target.value)}
              placeholder="粘贴 vless:// / hysteria2:// / anytls:// / tuic:// / trojan:// / ss:// / vmess:// / snell:// 或完整 JSON/YAML"
              className="w-full p-3 rounded-lg border border-border bg-surface text-ink-primary font-mono focus:outline-none focus:border-accent"
            />
          </div>
        ) : (
          <div>
            <label
              htmlFor="sub-url"
              className="block text-xs font-medium text-ink-secondary mb-1"
            >
              订阅地址（日志与界面自动脱敏保存）
            </label>
            <input
              id="sub-url"
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://example.com/sub"
              className="w-full min-h-[44px] px-3 rounded-lg border border-border bg-surface text-ink-primary font-mono focus:outline-none focus:border-accent"
            />
          </div>
        )}

        {error && (
          <div role="alert" className="text-sm font-medium text-ink-primary">
            {error}
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={busy}
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-accent px-4 text-sm font-medium text-white hover:bg-accent-hover disabled:opacity-50"
          >
            <Plus size={16} strokeWidth={1.5} aria-hidden="true" />
            <span>{busy ? "解析中..." : rawMode ? "解析并保存" : "添加并拉取"}</span>
          </button>
        </div>
      </form>

      <div className="rounded-xl border border-border bg-surface divide-y divide-border overflow-hidden">
        {subscriptions.length === 0 ? (
          <div className="p-8 text-center text-sm text-ink-muted">
            尚未添加任何订阅。
          </div>
        ) : (
          subscriptions.map((sub) => (
            <div
              key={sub.id}
              className="flex items-center justify-between gap-3 px-4 py-3.5"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-ink-primary truncate">
                    {sub.name}
                  </span>
                  <span className="shrink-0 rounded border border-border bg-surface-subtle px-1.5 py-0.5 text-[11px] font-mono text-ink-secondary uppercase">
                    {sub.format}
                  </span>
                </div>
                <div className="mt-1 text-xs text-ink-muted font-mono truncate">
                  {sub.url_masked}
                </div>
                <div className="mt-1 flex flex-wrap gap-x-3 text-xs text-ink-muted tabular-nums">
                  <span>{sub.node_count} 个节点</span>
                  <span>
                    更新于：{sub.updated_at ?? "尚未同步"}
                  </span>
                  {sub.auto_update_hours > 0 && (
                    <span>每 {sub.auto_update_hours} 小时自动更新</span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onRefresh(sub.id)}
                  aria-label={`更新订阅 ${sub.name}`}
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-ink-secondary hover:bg-surface-subtle hover:text-ink-primary disabled:opacity-50"
                >
                  <RefreshCw size={16} strokeWidth={1.5} />
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onDelete(sub.id)}
                  aria-label={`删除订阅 ${sub.name}`}
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-ink-secondary hover:bg-surface-subtle hover:text-ink-primary disabled:opacity-50"
                >
                  <Trash2 size={16} strokeWidth={1.5} />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
