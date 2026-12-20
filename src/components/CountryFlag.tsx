import { Globe } from "lucide-react";
import { FLAG_SVG } from "../assets/flags";

interface CountryFlagProps {
  code?: string | null;
  /** Sizing classes, e.g. "h-3 w-[18px]". */
  className?: string;
}

/**
 * Minimal SVG country flag (vendored 3:2 vectors, no emoji — Windows renders
 * emoji flags as letter pairs). Unknown / missing codes fall back to a plain
 * gray globe icon.
 */
export function CountryFlag({ code, className }: CountryFlagProps) {
  const normalized = (code ?? "").trim().toUpperCase();
  const svg = FLAG_SVG[normalized];
  if (!svg) {
    return (
      <Globe
        size={14}
        strokeWidth={1.6}
        className="shrink-0 text-ink-muted"
        aria-hidden="true"
      />
    );
  }
  return (
    <img
      src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`}
      alt=""
      aria-hidden="true"
      draggable={false}
      className={`block shrink-0 rounded-[3px] ring-1 ring-black/[0.08] ${
        className ?? "h-3 w-[18px]"
      }`}
    />
  );
}