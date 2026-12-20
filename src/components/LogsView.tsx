import { Trash2 } from "lucide-react";
import type { LogEntry } from "../types";

interface LogsViewProps {
  logs: LogEntry[];
  onClear: () => void;
}

export function LogsView({ logs, onClear }: LogsViewProps) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-[17px] font-semibold tracking-tight text-ink-primary">
            运行日志
          </h2>
          <p className="mt-0.5 text-xs text-ink-muted">
            已自动脱敏节点密钥、UUID、密码与订阅链接
          </p>
        </div>

        <button
          type="button"
          onClick={onClear}
          className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-black/[0.05] px-3.5 text-[13px] font-medium text-ink-secondary transition duration-150 hover:bg-black/[0.08] hover:text-ink-primary active:scale-[0.98]"
        >
          <Trash2 size={15} strokeWidth={1.6} aria-hidden="true" />
          <span>清空</span>
        </button>
      </div>

      <div className="rounded-2xl border border-black/[0.05] bg-surface shadow-card p-4 max-h-[65dvh] overflow-y-auto font-mono text-xs space-y-1.5">
        {logs.length === 0 ? (
          <div className="py-8 text-center text-ink-muted font-sans text-sm">
            暂无运行日志。
          </div>
        ) : (
          logs.map((entry, idx) => (
            <div
              key={`${entry.timestamp}-${idx}`}
              className="flex items-start gap-2 break-all leading-relaxed"
            >
              <span className="text-ink-muted shrink-0 tabular-nums">
                {entry.timestamp}
              </span>
              <span
                className={`shrink-0 font-semibold ${
                  entry.level === "ERROR"
                    ? "text-ink-primary"
                    : entry.level === "WARN"
                    ? "text-ink-secondary"
                    : "text-ink-muted"
                }`}
              >
                [{entry.level}]
              </span>
              <span className="text-ink-secondary shrink-0">
                {entry.source}:
              </span>
              <span className="text-ink-primary">{entry.message}</span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}