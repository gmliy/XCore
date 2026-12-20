import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import jsQR from "jsqr";
import { FileCode2, Plus, QrCode, RefreshCw, Trash2 } from "lucide-react";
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

const inputClass =
  "w-full min-h-[44px] px-3.5 rounded-xl bg-canvas text-sm text-ink-primary placeholder:text-ink-muted transition focus:outline-none focus:bg-white focus:ring-2 focus:ring-black/15";

const secondaryButtonClass =
  "inline-flex min-h-[44px] items-center gap-1.5 whitespace-nowrap rounded-full bg-black/[0.05] px-3.5 text-[13px] font-medium text-ink-primary transition duration-150 hover:bg-black/[0.08] active:scale-[0.98] disabled:opacity-40 disabled:active:scale-100";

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
  const [notice, setNotice] = useState<string | null>(null);
  const [qrBusy, setQrBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  /** Decode a QR code from an image file (gallery photo or camera capture). */
  async function decodeQrFile(file: File): Promise<string | null> {
    const objectUrl = URL.createObjectURL(file);
    try {
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error("无法读取所选图片"));
        img.src = objectUrl;
      });
      const maxSide = 1600;
      const scale = Math.min(
        1,
        maxSide / Math.max(img.naturalWidth, img.naturalHeight)
      );
      const width = Math.max(1, Math.round(img.naturalWidth * scale));
      const height = Math.max(1, Math.round(img.naturalHeight * scale));
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) return null;
      ctx.drawImage(img, 0, 0, width, height);
      const imageData = ctx.getImageData(0, 0, width, height);
      const code = jsQR(imageData.data, width, height);
      return code?.data ?? null;
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  }

  async function handleQrFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setQrBusy(true);
    setError(null);
    setNotice(null);
    try {
      const text = (await decodeQrFile(file))?.trim();
      if (!text) {
        setError("未能从图片中识别到二维码，请重新拍摄或选择其他图片。");
        return;
      }
      const now = new Date();
      const stamp = `${String(now.getHours()).padStart(2, "0")}:${String(
        now.getMinutes()
      ).padStart(2, "0")}`;
      if (/^https?:\/\//i.test(text)) {
        const label = `扫码订阅 ${stamp}`;
        await onAddSubscription(label, text, 24);
        setNotice(`已识别订阅链接，导入为「${label}」。`);
      } else if (
        /^[a-z][a-z0-9+.-]*:\/\//i.test(text) ||
        text.includes("proxies:") ||
        text.startsWith("{")
      ) {
        const label = `扫码节点 ${stamp}`;
        await onImportRaw(label, text);
        setNotice(`已识别节点配置，导入为「${label}」。`);
      } else {
        setError("二维码内容不是订阅链接（http/https）或节点配置。");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setQrBusy(false);
    }
  }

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
          <h2 className="text-[17px] font-semibold tracking-tight text-ink-primary">
            订阅管理
          </h2>
          <p className="mt-0.5 text-xs text-ink-muted">
            支持 sing-box JSON、Clash/Mihomo YAML 与 Base64 通用节点 URI
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => setRawMode((v) => !v)}
            aria-label={rawMode ? "切换链接导入" : "导入文本配置"}
            className={secondaryButtonClass}
          >
            <FileCode2 size={16} strokeWidth={1.6} aria-hidden="true" />
            <span>{rawMode ? "链接导入" : "文本导入"}</span>
          </button>
          <button
            type="button"
            disabled={busy || qrBusy}
            onClick={() => fileInputRef.current?.click()}
            aria-label="扫码或图片导入"
            className={secondaryButtonClass}
          >
            <QrCode size={16} strokeWidth={1.6} aria-hidden="true" />
            <span>{qrBusy ? "识别中..." : "扫码导入"}</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            tabIndex={-1}
            onChange={handleQrFile}
          />
        </div>
      </div>

      {notice && (
        <div
          role="status"
          className="rounded-xl bg-white/70 border border-black/[0.05] px-3.5 py-2.5 text-sm text-ink-primary"
        >
          {notice}
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-black/[0.05] bg-surface shadow-card p-4 sm:p-5 space-y-3.5"
      >
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2 min-w-0">
            <label
              htmlFor="sub-name"
              className="block text-xs font-medium text-ink-secondary mb-1.5"
            >
              名称
            </label>
            <input
              id="sub-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="例如：主用机场或自建节点"
              className={inputClass}
            />
          </div>

          {!rawMode && (
            <div className="min-w-0">
              <label
                htmlFor="sub-interval"
                className="block text-xs font-medium text-ink-secondary mb-1.5"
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
                className={`${inputClass} font-mono tabular-nums`}
              />
            </div>
          )}
        </div>

        {rawMode ? (
          <div>
            <label
              htmlFor="sub-raw"
              className="block text-xs font-medium text-ink-secondary mb-1.5"
            >
              配置内容（sing-box JSON / Clash YAML / 节点 URI / Base64）
            </label>
            <textarea
              id="sub-raw"
              rows={5}
              value={rawContent}
              onChange={(e) => setRawContent(e.target.value)}
              placeholder="粘贴 vless:// / hysteria2:// / anytls:// / tuic:// / trojan:// / ss:// / vmess:// / snell:// 或完整 JSON/YAML"
              className="w-full p-3.5 rounded-xl bg-canvas text-ink-primary font-mono text-xs placeholder:text-ink-muted transition focus:outline-none focus:bg-white focus:ring-2 focus:ring-black/15"
            />
          </div>
        ) : (
          <div>
            <label
              htmlFor="sub-url"
              className="block text-xs font-medium text-ink-secondary mb-1.5"
            >
              订阅地址（日志与界面自动脱敏保存）
            </label>
            <input
              id="sub-url"
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://example.com/sub"
              className={`${inputClass} font-mono`}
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
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-accent px-5 text-sm font-medium text-white transition duration-150 hover:bg-accent-hover active:scale-[0.98] disabled:opacity-40 disabled:active:scale-100"
          >
            <Plus size={16} strokeWidth={1.8} aria-hidden="true" />
            <span>{busy ? "解析中..." : rawMode ? "解析并保存" : "添加并拉取"}</span>
          </button>
        </div>
      </form>

      <div className="rounded-2xl border border-black/[0.05] bg-surface shadow-card divide-y divide-black/[0.06] overflow-hidden">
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
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-sm font-medium text-ink-primary truncate">
                    {sub.name}
                  </span>
                  <span className="shrink-0 rounded-md bg-black/[0.05] px-1.5 py-0.5 text-[11px] font-mono text-ink-secondary uppercase">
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
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-ink-secondary transition-colors hover:bg-black/[0.05] hover:text-ink-primary disabled:opacity-40"
                >
                  <RefreshCw size={16} strokeWidth={1.6} />
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onDelete(sub.id)}
                  aria-label={`删除订阅 ${sub.name}`}
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-ink-secondary transition-colors hover:bg-black/[0.05] hover:text-ink-primary disabled:opacity-40"
                >
                  <Trash2 size={16} strokeWidth={1.6} />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}