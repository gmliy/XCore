import type { Config } from "tailwindcss";

export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        surface: {
          DEFAULT: "#FFFFFF",
          subtle: "#F4F4F5",
          hover: "#FAFAFA",
        },
        border: {
          DEFAULT: "#E4E4E7",
          strong: "#A1A1AA",
        },
        accent: {
          DEFAULT: "#09090B",
          hover: "#27272A",
          soft: "#F4F4F5",
          border: "#E4E4E7",
        },
        ink: {
          primary: "#111827",
          secondary: "#52525B",
          muted: "#71717A",
        },
        status: {
          connected: "#16A34A",
          idle: "#A1A1AA",
        },
      },
      fontFamily: {
        sans: [
          '"PingFang SC"',
          '"Hiragino Sans GB"',
          '"Microsoft YaHei"',
          '"Noto Sans SC"',
          "-apple-system",
          "BlinkMacSystemFont",
          '"Segoe UI"',
          "Roboto",
          "sans-serif",
        ],
        mono: [
          '"SF Mono"',
          '"JetBrains Mono"',
          "ui-monospace",
          "SFMono-Regular",
          "Menlo",
          "Consolas",
          "monospace",
        ],
      },
    },
  },
  plugins: [],
} satisfies Config;
