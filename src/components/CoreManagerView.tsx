import { CheckCircle2, Download, ShieldCheck } from "lucide-react";
import type { CoreBinaryStatus, CoreType, PrivilegeStatus } from "../types";

interface CoreManagerViewProps {
  cores: CoreBinaryStatus[];
  privilege: PrivilegeStatus | null;
  busyCore: CoreType | null;
  busyPrivilege: boolean;
  onDownloadCore: (core: CoreType) => Promise<void>;
  onInstallPrivilege: () => Promise<void>;
}

const CORE_META: Record<CoreType, { title: string; role: string }> = {
  singbox: {
    title: "sing-box (>= 1.12)",
    role: "默认主力内核，支持 AnyTLS / Hysteria2 / TUIC / VLESS REALITY / SS2022",
  },
  mihomo: {
    title: "Mihomo (Clash Meta)",
    role: "Clash YAML 策略组、Snell 与 ShadowQUIC 专用调度内核",
  },
  xray: {
    title: "Xray-core",
    role: "VLESS + XHTTP / SplitHTTP + REALITY 与 mKCP 抗干扰内核",
  },
};

export function CoreManagerView({
  cores,
  privilege,
  busyCore,
  busyPrivilege,
  onDownloadCore,
  onInstallPrivilege,
}: CoreManagerViewProps) {
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-base font-semibold text-ink-primary">
          桌面端多内核管理
        </h2>
        <p className="text-xs text-ink-muted">
          按需下载二进制并执行 SHA256 校验，切换内核前自动校验新配置文件
        </p>
      </div>

      <div className="space-y-3">
        {cores.map((item) => {
          const meta = CORE_META[item.core];
          const downloading = busyCore === item.core;
          return (
            <div
              key={item.core}
              className="rounded-xl border border-border bg-surface p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-ink-primary">
                    {meta.title}
                  </span>
                  {item.installed && (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-ink-primary">
                      <CheckCircle2 size={14} strokeWidth={1.5} />
                      <span>
                        {item.sha256_verified ? "已校验" : "已就绪"}
                      </span>
                    </span>
                  )}
                </div>
                <p className="text-xs text-ink-secondary">{meta.role}</p>
                <p className="text-xs font-mono text-ink-muted truncate">
                  {item.version ? `版本：${item.version}` : "尚未下载"}
                </p>
              </div>

              <button
                type="button"
                disabled={downloading}
                onClick={() => onDownloadCore(item.core)}
                className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-border bg-surface px-4 text-sm font-medium text-ink-primary hover:bg-surface-subtle disabled:opacity-50"
              >
                <Download size={16} strokeWidth={1.5} aria-hidden="true" />
                <span>
                  {downloading
                    ? "下载校验中..."
                    : item.installed
                    ? "重新校验下载"
                    : "按需下载"}
                </span>
              </button>
            </div>
          );
        })}
      </div>

      {privilege && (
        <section className="rounded-xl border border-border bg-surface p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-sm font-semibold text-ink-primary">
              <ShieldCheck size={18} strokeWidth={1.5} className="text-ink-secondary" />
              <span>TUN 提权服务（{privilege.mechanism}）</span>
            </div>
            <p className="text-xs text-ink-secondary">
              状态：{privilege.tun_service_installed ? "已安装" : "未安装"} ·{" "}
              {privilege.tun_service_running ? "运行中" : "未启动"}
            </p>
          </div>

          <button
            type="button"
            disabled={busyPrivilege}
            onClick={onInstallPrivilege}
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center whitespace-nowrap rounded-lg bg-accent px-4 text-sm font-medium text-white hover:bg-accent-hover disabled:opacity-50"
          >
            {busyPrivilege ? "安装中..." : "安装 / 修复提权服务"}
          </button>
        </section>
      )}
    </div>
  );
}
