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
        <div>
          <h2 className="text-base font-semibold text-ink-primary">运行日志</h2>
          <p className="text-xs text-ink-muted">
            已自动脱敏节点密钥、UUID、密码与订阅链接
          </p>
        </div>

        <button
          type="button"
          onClick={onClear}
          className="inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded-lg border border-border bg-surface text-sm font-medium text-ink-secondary hover:bg-surface-subtle"
        >
          <Trash2 size={16} strokeWidth={1.5} aria-hidden="true" />
          <span>清空</span>
        </button>
      </div>

      <div className="rounded-xl border border-border bg-surface-subtle p-3 max-h-[65dvh] overflow-y-auto font-mono text-xs space-y-1.5">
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
