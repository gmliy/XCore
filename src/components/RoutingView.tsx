import { useEffect, useState, type FormEvent } from "react";
import { open, save } from "@tauri-apps/plugin-dialog";
import { openUrl } from "@tauri-apps/plugin-opener";
import {
  Archive,
  Download,
  ExternalLink,
  RefreshCw,
  Route,
  Save,
  Smartphone,
  Upload,
} from "lucide-react";
import { xcoreApi } from "../api/tauri";
import type { AppSettings, PlatformKind, UpdateInfo } from "../types";

interface RoutingViewProps {
  settings: AppSettings;
  busy: boolean;
  platform: PlatformKind;
  onSaveSettings: (settings: AppSettings) => Promise<void>;
  onDownloadRulesets: () => Promise<void>;
  onBackupImported: () => Promise<void>;
}

const RELEASES_URL = "https://github.com/gmliy/XCore/releases";

function parseRuleLines(text: string): string[] {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

export function RoutingView({
  settings,
  busy,
  platform,
  onSaveSettings,
  onDownloadRulesets,
  onBackupImported,
}: RoutingViewProps) {
  const [draft, setDraft] = useState<AppSettings>(settings);
  const [notice, setNotice] = useState<string | null>(null);
  const [directText, setDirectText] = useState(() =>
    (settings.direct_rules ?? []).join("\n")
  );
  const [proxyText, setProxyText] = useState(() =>
    (settings.proxy_rules ?? []).join("\n")
  );
  const [bypassText, setBypassText] = useState(() =>
    (settings.bypass_apps ?? []).join("\n")
  );
  const [appVersion, setAppVersion] = useState<string | null>(null);
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [backupBusy, setBackupBusy] = useState(false);
  const [backupFeedback, setBackupFeedback] = useState<string | null>(null);

  useEffect(() => {
    setDraft(settings);
    setDirectText((settings.direct_rules ?? []).join("\n"));
    setProxyText((settings.proxy_rules ?? []).join("\n"));
    setBypassText((settings.bypass_apps ?? []).join("\n"));
  }, [settings]);

  useEffect(() => {
    xcoreApi
      .getAppVersion()
      .then((version) => {
        if (version) setAppVersion(version);
      })
      .catch(() => {});
  }, []);

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setNotice(null);
    await onSaveSettings({
      ...draft,
      direct_rules: parseRuleLines(directText),
      proxy_rules: parseRuleLines(proxyText),
      bypass_apps: parseRuleLines(bypassText),
    });
    setNotice("分流与 DNS 设置已保存，下次连接或重载生效。");
  }

  async function handleCheckUpdates() {
    setCheckingUpdate(true);
    setBackupFeedback(null);
    try {
      const info = await xcoreApi.checkForUpdates();
      setUpdateInfo(info);
      setAppVersion(info.current_version);
    } catch (err) {
      setBackupFeedback(err instanceof Error ? err.message : String(err));
    } finally {
      setCheckingUpdate(false);
    }
  }

  async function handleOpenRelease() {
    setBackupFeedback(null);
    try {
      await openUrl(updateInfo?.release_url ?? RELEASES_URL);
    } catch (err) {
      setBackupFeedback(err instanceof Error ? err.message : String(err));
    }
  }

  async function handleExportBackup() {
    setBackupBusy(true);
    setBackupFeedback(null);
    try {
      const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
      const target = await save({
        title: "导出 XCore 配置备份",
        defaultPath: `xcore-backup-${stamp}.json`,
        filters: [{ name: "JSON", extensions: ["json"] }],
      });
      if (!target) return;
      const result = await xcoreApi.exportConfigBackup(String(target));
      setBackupFeedback(
        `备份已导出：${result.path}（${result.subscriptions} 个订阅 · ${result.nodes} 个节点）`
      );
    } catch (err) {
      setBackupFeedback(err instanceof Error ? err.message : String(err));
    } finally {
      setBackupBusy(false);
    }
  }

  async function handleImportBackup() {
    setBackupBusy(true);
    setBackupFeedback(null);
    try {
      const target = await open({
        title: "选择 XCore 配置备份文件",
        filters: [{ name: "JSON", extensions: ["json"] }],
      });
      if (!target) return;
      const result = await xcoreApi.importConfigBackup(String(target));
      setBackupFeedback(
        `备份已导入：${result.subscriptions} 个订阅 · ${result.nodes} 个节点，列表已刷新`
      );
      await onBackupImported();
    } catch (err) {
      setBackupFeedback(err instanceof Error ? err.message : String(err));
    } finally {
      setBackupBusy(false);
    }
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

        <div className="space-y-3 border-t border-border pt-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-ink-primary">
            <Route
              size={18}
              strokeWidth={1.5}
              className="text-ink-secondary"
              aria-hidden="true"
            />
            <span>自定义分流规则</span>
          </div>
          <p className="text-xs text-ink-muted">
            每行一个域名或 CIDR，自定义规则优先于内置地理分流，对三个内核同时生效
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="min-w-0">
              <label
                htmlFor="direct-rules"
                className="block text-xs font-medium text-ink-secondary mb-1"
              >
                强制直连
              </label>
              <textarea
                id="direct-rules"
                rows={4}
                value={directText}
                onChange={(e) => setDirectText(e.target.value)}
                placeholder={"example.com\n192.168.0.0/24"}
                className="w-full resize-y rounded-lg border border-border bg-surface p-3 font-mono text-xs text-ink-primary focus:outline-none focus:border-accent"
              />
            </div>
            <div className="min-w-0">
              <label
                htmlFor="proxy-rules"
                className="block text-xs font-medium text-ink-secondary mb-1"
              >
                强制代理
              </label>
              <textarea
                id="proxy-rules"
                rows={4}
                value={proxyText}
                onChange={(e) => setProxyText(e.target.value)}
                placeholder={"openai.com\n2000:db8::/32"}
                className="w-full resize-y rounded-lg border border-border bg-surface p-3 font-mono text-xs text-ink-primary focus:outline-none focus:border-accent"
              />
            </div>
          </div>
        </div>

        {platform === "android" && (
          <div className="space-y-3 border-t border-border pt-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-ink-primary">
              <Smartphone
                size={18}
                strokeWidth={1.5}
                className="text-ink-secondary"
                aria-hidden="true"
              />
              <span>分应用代理绕过（Android）</span>
            </div>
            <p className="text-xs text-ink-muted">
              每行一个应用包名，列表中的应用流量不经过 VPN 隧道，保存并重连后生效
            </p>
            <textarea
              rows={4}
              aria-label="绕过 VPN 的应用包名"
              value={bypassText}
              onChange={(e) => setBypassText(e.target.value)}
              placeholder={"com.tencent.mm\ncom.eg.android.AlipayGphone"}
              className="w-full resize-y rounded-lg border border-border bg-surface p-3 font-mono text-xs text-ink-primary focus:outline-none focus:border-accent"
            />
          </div>
        )}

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

      <section className="space-y-3 rounded-xl border border-border bg-surface p-4 sm:p-5">
        <div className="flex items-center gap-2 text-sm font-semibold text-ink-primary">
          <Archive
            size={18}
            strokeWidth={1.5}
            className="text-ink-secondary"
            aria-hidden="true"
          />
          <span>版本、更新与备份</span>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-secondary tabular-nums">
          <span>当前版本 {appVersion ?? "…"}</span>
          {updateInfo && (
            <span>
              最新版本 {updateInfo.latest_version} ·{" "}
              {updateInfo.update_available ? "发现新版本" : "已是最新"}
            </span>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={checkingUpdate || backupBusy}
            onClick={handleCheckUpdates}
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-border bg-surface px-3 text-sm font-medium text-ink-primary hover:bg-surface-subtle disabled:opacity-50"
          >
            <RefreshCw size={15} strokeWidth={1.5} aria-hidden="true" />
            <span>{checkingUpdate ? "检查中..." : "检查更新"}</span>
          </button>
          <button
            type="button"
            disabled={backupBusy}
            onClick={handleOpenRelease}
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-border bg-surface px-3 text-sm font-medium text-ink-primary hover:bg-surface-subtle disabled:opacity-50"
          >
            <ExternalLink size={15} strokeWidth={1.5} aria-hidden="true" />
            <span>Release 页面</span>
          </button>
          <button
            type="button"
            disabled={checkingUpdate || backupBusy}
            onClick={handleExportBackup}
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-border bg-surface px-3 text-sm font-medium text-ink-primary hover:bg-surface-subtle disabled:opacity-50"
          >
            <Download size={15} strokeWidth={1.5} aria-hidden="true" />
            <span>{backupBusy ? "处理中..." : "导出备份"}</span>
          </button>
          <button
            type="button"
            disabled={checkingUpdate || backupBusy}
            onClick={handleImportBackup}
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-border bg-surface px-3 text-sm font-medium text-ink-primary hover:bg-surface-subtle disabled:opacity-50"
          >
            <Upload size={15} strokeWidth={1.5} aria-hidden="true" />
            <span>导入备份</span>
          </button>
        </div>
        {backupFeedback && (
          <p className="break-words text-xs text-ink-secondary">
            {backupFeedback}
          </p>
        )}
        <p className="text-xs text-ink-muted">
          备份包含完整设置、订阅地址与节点信息，请妥善保管导出文件
        </p>
      </section>
    </div>
  );
}
