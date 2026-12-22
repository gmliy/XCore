import { useEffect, useState } from "react";
import { open, save } from "@tauri-apps/plugin-dialog";
import { openUrl } from "@tauri-apps/plugin-opener";
import { ChevronRight, Download, ExternalLink, RefreshCw, Save, Smartphone, Upload } from "lucide-react";
import { xcoreApi } from "../api/tauri";
import { ConnectionsPanel } from "./ConnectionsPanel";
import { CoreManagerView } from "./CoreManagerView";
import { LogsView } from "./LogsView";
import { ToggleSwitch } from "./ToggleSwitch";
import type {
  AppSettings,
  CoreBinaryStatus,
  CoreSelectionMode,
  CoreType,
  LogEntry,
  PlatformKind,
  PrivilegeStatus,
  UpdateInfo,
} from "../types";

interface SettingsViewProps {
  settings: AppSettings;
  busy: boolean;
  platform: PlatformKind;
  isMobile: boolean;
  logs: LogEntry[];
  cores: CoreBinaryStatus[];
  privilege: PrivilegeStatus | null;
  busyCore: CoreType | null;
  busyPrivilege: boolean;
  onCoreChange: (selection: CoreSelectionMode) => Promise<void>;
  onSaveSettings: (settings: AppSettings) => Promise<void>;
  onDownloadRulesets: () => Promise<void>;
  onBackupImported: () => Promise<void>;
  onClearLogs: () => void;
  onDownloadCore: (core: CoreType) => Promise<void>;
  onInstallPrivilege: () => Promise<void>;
}

const RELEASES_URL = "https://github.com/gmliy/XCore/releases";

const CORE_OPTIONS: { value: CoreSelectionMode; label: string }[] = [
  { value: "auto", label: "自动选核" },
  { value: "singbox", label: "sing-box" },
  { value: "mihomo", label: "Mihomo" },
  { value: "xray", label: "Xray-core" },
];

function parseRuleLines(text: string): string[] {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

const inputClass =
  "w-full h-10 md:h-8 px-3.5 rounded-xl bg-canvas text-sm text-ink-primary font-mono placeholder:text-ink-muted transition focus:outline-none focus:bg-white focus:ring-2 focus:ring-black/15";

const textareaClass =
  "w-full resize-y rounded-xl bg-canvas p-3.5 font-mono text-xs text-ink-primary placeholder:text-ink-muted transition focus:outline-none focus:bg-white focus:ring-2 focus:ring-black/15";

const secondaryButtonClass =
  "inline-flex h-8 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-black/[0.05] px-3.5 text-[13px] font-medium text-ink-primary transition duration-150 hover:bg-black/[0.08] active:scale-[0.98] disabled:opacity-40 disabled:active:scale-100";

const rowButtonClass =
  "w-full flex items-center justify-between gap-3 px-4 py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black/20 transition-colors hover:bg-black/[0.02]";

const rowSaveButtonClass =
  "inline-flex h-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-accent px-4 text-[13px] font-medium text-white transition duration-150 hover:bg-accent-hover active:scale-[0.98] disabled:opacity-40 disabled:active:scale-100";

export function SettingsView({
  settings,
  busy,
  platform,
  isMobile,
  logs,
  cores,
  privilege,
  busyCore,
  busyPrivilege,
  onCoreChange,
  onSaveSettings,
  onDownloadRulesets,
  onBackupImported,
  onClearLogs,
  onDownloadCore,
  onInstallPrivilege,
}: SettingsViewProps) {
  const [draft, setDraft] = useState<AppSettings>(settings);
  const [notice, setNotice] = useState<string | null>(null);
  const [directText, setDirectText] = useState(() => (settings.direct_rules ?? []).join("\n"));
  const [proxyText, setProxyText] = useState(() => (settings.proxy_rules ?? []).join("\n"));
  const [bypassText, setBypassText] = useState(() => (settings.bypass_apps ?? []).join("\n"));
  const [appVersion, setAppVersion] = useState<string | null>(null);
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [backupBusy, setBackupBusy] = useState(false);
  const [backupFeedback, setBackupFeedback] = useState<string | null>(null);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [customRulesOpen, setCustomRulesOpen] = useState(false);
  const [dnsOpen, setDnsOpen] = useState(false);

  const customRuleCount = (settings.direct_rules?.length ?? 0) + (settings.proxy_rules?.length ?? 0);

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

  async function saveDraft() {
    setNotice(null);
    await onSaveSettings({
      ...draft,
      direct_rules: parseRuleLines(directText),
      proxy_rules: parseRuleLines(proxyText),
      bypass_apps: parseRuleLines(bypassText),
    });
    setNotice("设置已保存，下次连接时生效。");
  }

  /**
   * 苹果原生式即时保存：FakeIP / IPv6 双栈等开关拨动后立即落盘。
   */
  async function handleInstantSave(patch: Partial<AppSettings>) {
    setNotice(null);
    await onSaveSettings({
      ...draft,
      ...patch,
      direct_rules: parseRuleLines(directText),
      proxy_rules: parseRuleLines(proxyText),
      bypass_apps: parseRuleLines(bypassText),
    });
    setNotice("设置已保存，下次连接时生效。");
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
      <div className="min-w-0">
        <h2 className="text-[17px] font-semibold tracking-tight text-ink-primary">
          设置
        </h2>
      </div>

      {notice && <p className="text-sm font-medium text-ink-primary">{notice}</p>}

      {/* Card 1 · 基础设置：纯白圆角分组列表，毛玻璃分割线 */}
      <section className="rounded-2xl border border-black/[0.05] bg-surface shadow-card divide-y divide-black/[0.06]">
        <div className="px-4 py-3 flex items-center justify-between gap-3">
          <div className="min-w-0 flex flex-col gap-0.5">
            <div className="text-sm font-medium text-ink-primary">FakeIP</div>
            <div className="text-xs text-ink-muted">防止 DNS 泄漏</div>
          </div>
          <ToggleSwitch
            checked={draft.fakeip_enabled}
            disabled={busy}
            onChange={(next) => handleInstantSave({ fakeip_enabled: next })}
            label="FakeIP"
          />
        </div>
        <div className="px-4 py-3 flex items-center justify-between gap-3">
          <div className="min-w-0 flex flex-col gap-0.5">
            <div className="text-sm font-medium text-ink-primary">IPv6 双栈</div>
            <div className="text-xs text-ink-muted">同时路由 IPv6 流量</div>
          </div>
          <ToggleSwitch
            checked={draft.ipv6_enabled}
            disabled={busy}
            onChange={(next) => handleInstantSave({ ipv6_enabled: next })}
            label="IPv6 双栈"
          />
        </div>
        <div className="px-4 py-3 flex items-center justify-between gap-3">
          <div className="min-w-0 flex flex-col gap-0.5">
            <div className="text-sm font-medium text-ink-primary">分流规则库</div>
            <div className="text-xs text-ink-muted">更新订阅与内置规则集</div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onDownloadRulesets}
            className={secondaryButtonClass}
          >
            <Download size={14} strokeWidth={1.6} aria-hidden="true" />
            <span>更新规则</span>
          </button>
        </div>
      </section>

      {/* Card 2 · 分流与 DNS：默认全部折叠为干净单行，点整行平滑展开，行内保存 */}
      <section className="space-y-2">
        {/* 自定义分流规则 */}
        <div className="rounded-2xl border border-black/[0.05] bg-surface shadow-card overflow-hidden">
          <button
            type="button"
            onClick={() => setCustomRulesOpen((v) => !v)}
            aria-expanded={customRulesOpen}
            className={rowButtonClass}
          >
            <div className="min-w-0 flex flex-col gap-0.5">
              <div className="text-sm font-medium text-ink-primary">自定义分流规则</div>
              <div className="text-xs text-ink-muted">
                每行一个域名或网段，优先于内置分流
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-xs font-medium text-ink-secondary tabular-nums">
                {customRuleCount} 条
              </span>
              <ChevronRight
                size={16}
                strokeWidth={1.8}
                className={`text-ink-muted transition-transform duration-200 ${
                  customRulesOpen ? "rotate-90" : ""
                }`}
                aria-hidden="true"
              />
            </div>
          </button>
          <div
            className="border-t border-black/[0.06] overflow-hidden transition-[max-height,opacity] duration-300 ease-out"
            style={{
              maxHeight: customRulesOpen ? (isMobile ? 520 : 340) : 0,
              opacity: customRulesOpen ? 1 : 0,
            }}
          >
            <div className="px-4 py-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="min-w-0">
                <label
                  htmlFor="direct-rules"
                  className="block text-xs font-medium text-ink-secondary mb-1.5"
                >
                  强制直连
                </label>
                <textarea
                  id="direct-rules"
                  rows={4}
                  value={directText}
                  onChange={(e) => setDirectText(e.target.value)}
                  placeholder="example.com\n192.168.0.0/24"
                  className={textareaClass}
                />
              </div>
              <div className="min-w-0">
                <label
                  htmlFor="proxy-rules"
                  className="block text-xs font-medium text-ink-secondary mb-1.5"
                >
                  强制代理
                </label>
                <textarea
                  id="proxy-rules"
                  rows={4}
                  value={proxyText}
                  onChange={(e) => setProxyText(e.target.value)}
                  placeholder="openai.com\n2000:db8::/32"
                  className={textareaClass}
                />
              </div>
            </div>

            {platform === "android" && (
              <div className="px-4 pt-3 pb-2 border-t border-black/[0.06]">
                <div className="flex items-center gap-2 text-sm font-semibold text-ink-primary">
                  <Smartphone
                    size={16}
                    strokeWidth={1.6}
                    className="text-ink-secondary"
                    aria-hidden="true"
                  />
                  <span>分应用绕过</span>
                </div>
                <p className="text-xs text-ink-muted">
                  每行一个应用包名，列表中的应用不走代理
                </p>
                <textarea
                  rows={4}
                  aria-label="绕过代理的应用包名"
                  value={bypassText}
                  onChange={(e) => setBypassText(e.target.value)}
                  placeholder="com.tencent.mm\ncom.eg.android.AlipayGphone"
                  className={textareaClass}
                />
              </div>
            )}

            <div className="px-4 pt-3 flex justify-end">
              <button type="button" disabled={busy} onClick={saveDraft} className={rowSaveButtonClass}>
                <Save size={14} strokeWidth={1.8} aria-hidden="true" />
                <span>保存</span>
              </button>
            </div>
          </div>
        </div>

        {/* DNS 设置 */}
        <div className="rounded-2xl border border-black/[0.05] bg-surface shadow-card overflow-hidden">
          <button
            type="button"
            onClick={() => setDnsOpen((v) => !v)}
            aria-expanded={dnsOpen}
            className={rowButtonClass}
          >
            <div className="min-w-0 flex flex-col gap-0.5">
              <div className="text-sm font-medium text-ink-primary">DNS 设置</div>
              <div className="text-xs text-ink-muted">国内直连 / 海外代理（DoH）</div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-xs font-medium text-ink-secondary">DoH</span>
              <ChevronRight
                size={16}
                strokeWidth={1.8}
                className={`text-ink-muted transition-transform duration-200 ${dnsOpen ? "rotate-90" : ""}`}
                aria-hidden="true"
              />
            </div>
          </button>
          <div
            className="border-t border-black/[0.06] overflow-hidden transition-[max-height,opacity] duration-300 ease-out"
            style={{
              maxHeight: dnsOpen ? 200 : 0,
              opacity: dnsOpen ? 1 : 0,
            }}
          >
            <div className="px-4 py-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="min-w-0">
                <label
                  htmlFor="cn-dns"
                  className="block text-xs font-medium text-ink-secondary mb-1.5"
                >
                  国内直连
                </label>
                <input
                  id="cn-dns"
                  type="text"
                  value={draft.cn_dns}
                  onChange={(e) => setDraft({ ...draft, cn_dns: e.target.value })}
                  className={inputClass}
                />
              </div>
              <div className="min-w-0">
                <label
                  htmlFor="remote-dns"
                  className="block text-xs font-medium text-ink-secondary mb-1.5"
                >
                  海外代理
                </label>
                <input
                  id="remote-dns"
                  type="text"
                  value={draft.remote_dns}
                  onChange={(e) => setDraft({ ...draft, remote_dns: e.target.value })}
                  className={inputClass}
                />
              </div>
            </div>
            <div className="px-4 pt-3 flex justify-end">
              <button type="button" disabled={busy} onClick={saveDraft} className={rowSaveButtonClass}>
                <Save size={14} strokeWidth={1.8} aria-hidden="true" />
                <span>保存</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Card 3 · 备份与更新：紧凑操作 + 版本号 */}
      <section className="rounded-2xl border border-black/[0.05] bg-surface shadow-card p-4 sm:p-5">
        <h3 className="text-sm font-semibold text-ink-primary">备份与更新</h3>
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
            className={secondaryButtonClass}
          >
            <RefreshCw size={14} strokeWidth={1.6} aria-hidden="true" />
            <span>{checkingUpdate ? "检查中…" : "检查更新"}</span>
          </button>
          <button
            type="button"
            disabled={backupBusy}
            onClick={handleOpenRelease}
            className={secondaryButtonClass}
          >
            <ExternalLink size={14} strokeWidth={1.6} aria-hidden="true" />
            <span>官方主页</span>
          </button>
          <button
            type="button"
            disabled={checkingUpdate || backupBusy}
            onClick={handleExportBackup}
            className={secondaryButtonClass}
          >
            <Download size={14} strokeWidth={1.6} aria-hidden="true" />
            <span>{backupBusy ? "处理中…" : "导出备份"}</span>
          </button>
          <button
            type="button"
            disabled={checkingUpdate || backupBusy}
            onClick={handleImportBackup}
            className={secondaryButtonClass}
          >
            <Upload size={14} strokeWidth={1.6} aria-hidden="true" />
            <span>导入备份</span>
          </button>
        </div>
        {backupFeedback && (
          <p className="break-words text-xs text-ink-secondary">{backupFeedback}</p>
        )}
        <p className="text-xs text-ink-muted">
          备份包含设置、订阅与节点信息，请妥善保管
        </p>
      </section>

      {/* Card 4 · 高级设置：默认折叠 */}
      <section className="space-y-4">
        <button
          type="button"
          onClick={() => setAdvancedOpen((v) => !v)}
          aria-expanded={advancedOpen}
          className="w-full flex items-center justify-between rounded-2xl border border-black/[0.05] bg-surface shadow-card px-4 h-11 text-sm font-medium text-ink-primary transition-colors hover:bg-black/[0.02] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black/20"
        >
          <span>高级设置</span>
          <ChevronRight
            size={16}
            strokeWidth={1.8}
            className={`text-ink-muted transition-transform duration-200 ${
              advancedOpen ? "rotate-90" : ""
            }`}
            aria-hidden="true"
          />
        </button>

        {advancedOpen && (
          <div className="space-y-4">
            {/* 本地端口 */}
            <div className="rounded-2xl border border-black/[0.05] bg-surface shadow-card p-4 sm:p-5">
              <label
                htmlFor="mixed-port"
                className="block text-xs font-medium text-ink-secondary mb-1.5"
              >
                本地端口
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
                className={`${inputClass} sm:w-48 tabular-nums`}
              />
              <p className="mt-1.5 text-xs text-ink-muted">
                本地混合代理端口，修改后点击「保存」生效
              </p>
            </div>

            {!isMobile && (
              <>
                <div className="rounded-2xl border border-black/[0.05] bg-surface shadow-card p-4 sm:p-5 space-y-3">
                  <div className="text-sm font-semibold text-ink-primary">内核选择</div>
                  <div
                    className="grid grid-cols-2 gap-1 rounded-xl bg-track/80 p-1 sm:grid-cols-4"
                    role="radiogroup"
                    aria-label="内核选择"
                  >
                    {CORE_OPTIONS.map((option) => {
                      const active = settings.core_selection === option.value;
                      return (
                        <button
                          key={option.value}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          disabled={busy}
                          onClick={() => onCoreChange(option.value)}
                          className={`h-8 whitespace-nowrap rounded-lg px-2 text-[13px] transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black/20 ${
                            active
                              ? "bg-white text-ink-primary font-medium shadow-seg"
                              : "text-ink-secondary font-normal hover:text-ink-primary"
                          }`}
                        >
                          {option.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <CoreManagerView
                  cores={cores}
                  privilege={privilege}
                  busyCore={busyCore}
                  busyPrivilege={busyPrivilege}
                  onDownloadCore={onDownloadCore}
                  onInstallPrivilege={onInstallPrivilege}
                />
              </>
            )}

            <ConnectionsPanel isMobile={isMobile} />

            <LogsView logs={logs} onClear={onClearLogs} />
          </div>
        )}
      </section>
    </div>
  );
}
