import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import jsQR from "jsqr";
import { FileCode2, Plus, QrCode, RefreshCw, Trash2 } from "lucide-react";
import type { SubscriptionItem } from "../types";

interface SubscriptionViewProps {
  subscriptions: SubscriptionItem[];
  /** 首次订阅数据是否加载完毕（避免加载期把「空列表」误判为需要自动展开表单）。 */
  hydrated: boolean;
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
  "w-full h-10 md:h-8 px-3.5 rounded-xl bg-canvas text-sm text-ink-primary placeholder:text-ink-muted transition focus:outline-none focus:bg-white focus:ring-2 focus:ring-black/15";

/** 顶部次要操作胶囊：浅灰底、紧凑不折行。 */
const ghostButtonClass =
  "inline-flex h-9 md:h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-black/[0.05] px-3 text-[13px] font-medium text-ink-primary transition duration-150 hover:bg-black/[0.08] active:scale-[0.98] disabled:opacity-40 disabled:active:scale-100";

/** 表单内「链接导入 / 文本导入」分段控件按钮。 */
const segButtonClass = (active: boolean) =>
  `h-8 whitespace-nowrap rounded-lg px-2 text-[13px] transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-black/20 ${
    active
      ? "bg-white text-ink-primary font-medium shadow-seg"
      : "text-ink-secondary font-normal hover:text-ink-primary"
  }`;

export function SubscriptionView({
  subscriptions,
  hydrated,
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
  /** 新增订阅表单是否展开：默认折叠，数据就绪且订阅列表为空时自动展开。 */
  const [formOpen, setFormOpen] = useState(false);
  /** 用户是否手动展开过表单（避免数据加载完成后误收起用户打开的表单）。 */
  const formTouchedRef = useRef(false);
  const formWrapRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    // 数据未就绪时保持默认折叠，避免加载期闪烁
    if (!hydrated) return;
    if (subscriptions.length === 0) {
      // 订阅列表为空：自动展开表单引导添加
      setFormOpen(true);
    } else if (!formTouchedRef.current) {
      // 已有订阅且用户未手动展开：表单保持默认折叠
      setFormOpen(false);
    }
  }, [hydrated, subscriptions.length]);

  /** 打开新增表单（link=链接导入 / raw=文本导入），展开后平滑滚入视口。 */
  function openForm(mode: "link" | "raw") {
    setRawMode(mode === "raw");
    setFormOpen(true);
    formTouchedRef.current = true;
    window.setTimeout(() => {
      formWrapRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
      });
    }, 320);
  }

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
          setError("请粘贴订阅配置文本。");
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
      // 提交成功后自动收起表单
      setFormOpen(false);
      formTouchedRef.current = false;
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  return (
    <div>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[17px] font-semibold tracking-tight text-ink-primary">
            订阅管理
          </h2>
          <p className="mt-0.5 text-xs text-ink-muted">
            支持订阅链接、二维码或配置文本
          </p>
        </div>

        {/* 三个紧凑不折行操作按钮：纯黑「+ 添加」为主操作，浅灰「扫码 / 文本」为次操作 */}
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => openForm("link")}
            className="inline-flex h-9 md:h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-accent px-3 text-[13px] font-medium text-white transition duration-150 hover:bg-accent-hover active:scale-[0.98]"
          >
            <Plus size={14} strokeWidth={1.8} aria-hidden="true" />
            <span>添加</span>
          </button>
          <button
            type="button"
            disabled={busy || qrBusy}
            onClick={() => fileInputRef.current?.click()}
            className={ghostButtonClass}
          >
            <QrCode size={14} strokeWidth={1.6} aria-hidden="true" />
            <span>{qrBusy ? "识别中…" : "扫码"}</span>
          </button>
          <button
            type="button"
            onClick={() => openForm("raw")}
            className={ghostButtonClass}
          >
            <FileCode2 size={14} strokeWidth={1.6} aria-hidden="true" />
            <span>文本</span>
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
          className="mt-4 rounded-xl bg-white/70 border border-black/[0.05] px-3.5 py-2.5 text-sm text-ink-primary"
        >
          {notice}
        </div>
      )}

      {/* 主内容区：已有订阅列表置于页面最上方 */}
      <div className="mt-4 rounded-2xl border border-black/[0.05] bg-surface shadow-card divide-y divide-black/[0.06] overflow-hidden">
        {subscriptions.length === 0 ? (
          <div className="p-8 text-center text-sm text-ink-muted">
            尚未添加任何订阅。
          </div>
        ) : (
          subscriptions.map((sub) => (
            <div
              key={sub.id}
              className="flex items-center justify-between gap-3 px-4 py-3"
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
                  <span>更新于：{sub.updated_at ?? "尚未同步"}</span>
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
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full text-ink-secondary transition-colors hover:bg-black/[0.05] hover:text-ink-primary disabled:opacity-40"
                >
                  <RefreshCw size={15} strokeWidth={1.6} />
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onDelete(sub.id)}
                  aria-label={`删除订阅 ${sub.name}`}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full text-ink-secondary transition-colors hover:bg-black/[0.05] hover:text-ink-primary disabled:opacity-40"
                >
                  <Trash2 size={15} strokeWidth={1.6} />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* 新增订阅表单：默认折叠，点击「添加 / 文本」平滑展开，提交成功后自动收起 */}
      <div
        ref={formWrapRef}
        className={`grid transition-[grid-template-rows,visibility] duration-300 ease-in-out ${
          formOpen
            ? "mt-4 grid-rows-[1fr] visible"
            : "grid-rows-[0fr] invisible"
        }`}
      >
        <div className="min-h-0 overflow-hidden">
          <form
            onSubmit={handleSubmit}
            className="rounded-2xl border border-black/[0.05] bg-surface shadow-card p-4 sm:p-5 space-y-3"
          >
            {/* 导入方式切换：链接导入 / 文本导入 */}
            <div
              className="grid grid-cols-2 gap-1 rounded-xl bg-track/80 p-1"
              role="group"
              aria-label="导入方式"
            >
              <button
                type="button"
                onClick={() => setRawMode(false)}
                aria-pressed={!rawMode}
                className={segButtonClass(!rawMode)}
              >
                链接导入
              </button>
              <button
                type="button"
                onClick={() => setRawMode(true)}
                aria-pressed={rawMode}
                className={segButtonClass(rawMode)}
              >
                文本导入
              </button>
            </div>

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
                  placeholder="例如：主用机场"
                  className={inputClass}
                />
              </div>

              {!rawMode && (
                <div className="min-w-0">
                  <label
                    htmlFor="sub-interval"
                    className="block text-xs font-medium text-ink-secondary mb-1.5"
                  >
                    自动更新（小时）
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
                  配置内容
                </label>
                <textarea
                  id="sub-raw"
                  rows={5}
                  value={rawContent}
                  onChange={(e) => setRawContent(e.target.value)}
                  placeholder="粘贴节点链接或完整配置文本"
                  className="w-full p-3.5 rounded-xl bg-canvas text-ink-primary font-mono text-xs placeholder:text-ink-muted transition focus:outline-none focus:bg-white focus:ring-2 focus:ring-black/15"
                />
              </div>
            ) : (
              <div>
                <label
                  htmlFor="sub-url"
                  className="block text-xs font-medium text-ink-secondary mb-1.5"
                >
                  订阅链接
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
                className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-accent px-4 text-[13px] font-medium text-white transition duration-150 hover:bg-accent-hover active:scale-[0.98] disabled:opacity-40 disabled:active:scale-100"
              >
                <Plus size={15} strokeWidth={1.8} aria-hidden="true" />
                <span>{busy ? "处理中…" : rawMode ? "导入" : "添加订阅"}</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}