import type { Config } from "tailwindcss";

/**
 * Apple HIG-inspired minimal monochrome palette (macOS Sequoia / iOS 18 feel):
 * - canvas #F5F5F7 for the app background and sidebar
 * - pure white surfaces with hairline borders and feather-soft shadows
 * - Apple gray text ramp (#1D1D1F / #6E6E73 / #86868B)
 * - restrained pure-black accent; semantic color only for status dots & latency
 */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        canvas: {
          DEFAULT: "#F5F5F7",
        },
        surface: {
          DEFAULT: "#FFFFFF",
          subtle: "#F5F5F7",
          hover: "#F0F0F2",
        },
        border: {
          DEFAULT: "rgba(0, 0, 0, 0.06)",
          strong: "#D1D1D6",
        },
        accent: {
          DEFAULT: "#111111",
          hover: "#2C2C2E",
          soft: "#E8E8ED",
        },
        ink: {
          primary: "#1D1D1F",
          secondary: "#6E6E73",
          muted: "#86868B",
        },
        status: {
          connected: "#34C759",
          idle: "#AEAEB2",
        },
        track: "#E8E8ED",
        toggle: {
          off: "#D1D1D6",
        },
      },
      fontFamily: {
        sans: [
          "-apple-system",
          "BlinkMacSystemFont",
          '"SF Pro Display"',
          '"SF Pro Text"',
          '"PingFang SC"',
          '"Helvetica Neue"',
          '"Segoe UI"',
          "Roboto",
          "sans-serif",
        ],
        mono: [
          '"SF Mono"',
          "ui-monospace",
          "SFMono-Regular",
          "Menlo",
          "Consolas",
          "monospace",
        ],
      },
      boxShadow: {
        card: "0 1px 3px rgba(0, 0, 0, 0.04), 0 1px 2px rgba(0, 0, 0, 0.02)",
        pill: "0 1px 2px rgba(0, 0, 0, 0.06)",
        seg: "0 1px 2px rgba(0, 0, 0, 0.08)",
        knob: "0 1px 3px rgba(0, 0, 0, 0.16), 0 1px 1px rgba(0, 0, 0, 0.06)",
      },
    },
  },
  plugins: [],
} satisfies Config;