import { useEffect, useState, type FormEvent } from "react";
import { Download, Save } from "lucide-react";
import type { AppSettings } from "../types";

interface RoutingViewProps {
  settings: AppSettings;
  busy: boolean;
  onSaveSettings: (settings: AppSettings) => Promise<void>;
  onDownloadRulesets: () => Promise<void>;
}

export function RoutingView({
  settings,
  busy,
  onSaveSettings,
  onDownloadRulesets,
}: RoutingViewProps) {
  const [draft, setDraft] = useState<AppSettings>(settings);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setNotice(null);
    await onSaveSettings(draft);
    setNotice("分流与 DNS 设置已保存，下次连接或重载生效。");
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-ink-primary">
            分流与 DNS 防泄漏
          </h2>
          <p className="text-xs text-ink-muted">
            国内直连（geosite-cn / geoip-cn）、局域网私有 IP 直连、FakeIP 与国内外 DoH 分流
          </p>
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={onDownloadRulesets}
          className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-border bg-surface px-4 text-sm font-medium text-ink-primary hover:bg-surface-subtle disabled:opacity-50"
        >
          <Download size={16} strokeWidth={1.5} aria-hidden="true" />
          <span>更新规则集 (.srs)</span>
        </button>
      </div>

      <form
        onSubmit={handleSave}
        className="rounded-xl border border-border bg-surface p-4 sm:p-5 space-y-4"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="flex items-center justify-between rounded-lg border border-border bg-surface-subtle px-4 py-3 cursor-pointer">
            <div>
              <div className="text-sm font-medium text-ink-primary">
                FakeIP DNS 映射
              </div>
              <div className="text-xs text-ink-muted">
                减少远程解析延迟并防止本地 DNS 泄漏
              </div>
            </div>
            <input
              type="checkbox"
              checked={draft.fakeip_enabled}
              onChange={(e) =>
                setDraft({ ...draft, fakeip_enabled: e.target.checked })
              }
              className="h-5 w-5 accent-accent"
            />
          </label>

          <label className="flex items-center justify-between rounded-lg border border-border bg-surface-subtle px-4 py-3 cursor-pointer">
            <div>
              <div className="text-sm font-medium text-ink-primary">
                IPv4 / IPv6 双栈
              </div>
              <div className="text-xs text-ink-muted">
                同时路由 AAAA 记录与 IPv6 TUN 地址段
              </div>
            </div>
            <input
              type="checkbox"
              checked={draft.ipv6_enabled}
              onChange={(e) =>
                setDraft({ ...draft, ipv6_enabled: e.target.checked })
              }
              className="h-5 w-5 accent-accent"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="cn-dns"
              className="block text-xs font-medium text-ink-secondary mb-1"
            >
              国内直连 DoH 服务器
            </label>
            <input
              id="cn-dns"
              type="text"
              value={draft.cn_dns}
              onChange={(e) => setDraft({ ...draft, cn_dns: e.target.value })}
              className="w-full min-h-[44px] px-3 rounded-lg border border-border bg-surface text-ink-primary font-mono focus:outline-none focus:border-accent"
            />
          </div>

          <div>
            <label
              htmlFor="remote-dns"
              className="block text-xs font-medium text-ink-secondary mb-1"
            >
              海外代理 DoH 服务器
            </label>
            <input
              id="remote-dns"
              type="text"
              value={draft.remote_dns}
              onChange={(e) =>
                setDraft({ ...draft, remote_dns: e.target.value })
              }
              className="w-full min-h-[44px] px-3 rounded-lg border border-border bg-surface text-ink-primary font-mono focus:outline-none focus:border-accent"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="mixed-port"
            className="block text-xs font-medium text-ink-secondary mb-1"
          >
            本地 Mixed 端口（强制绑定 127.0.0.1）
          </label>
          <input
            id="mixed-port"
            type="number"
            min={1024}
            max={65535}
            value={draft.mixed_port}
            onChange={(e) =>
              setDraft({
                ...draft,
                mixed_port: Math.max(
                  1024,
                  Math.min(65535, Number(e.target.value) || 7890)
                ),
              })
            }
            className="w-full sm:w-48 min-h-[44px] px-3 rounded-lg border border-border bg-surface text-ink-primary font-mono tabular-nums focus:outline-none focus:border-accent"
          />
        </div>

        {notice && <p className="text-sm font-medium text-ink-primary">{notice}</p>}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={busy}
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-accent px-4 text-sm font-medium text-white hover:bg-accent-hover disabled:opacity-50"
          >
            <Save size={16} strokeWidth={1.5} aria-hidden="true" />
            <span>保存配置</span>
          </button>
        </div>
      </form>
    </div>
  );
}
