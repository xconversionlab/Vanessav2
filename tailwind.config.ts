import type { Config } from "tailwindcss";

// 2027 International SaaS Design System — Warm Ivory & Royal Purple with semantic tints.
const config: Config = {
  darkMode: ["class"],
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        background: "#F8F6F2",
        surface: "#FFFFFF",
        "surface-elevated": "#F1EFE9",
        border: "#E3DED4",
        "text-primary": "#20202C",
        "text-secondary": "#575666",
        "accent-primary": "#6338E8",
        "accent-secondary": "#1B438F",
        "info-soft": "#E1ECFF",
        "success-soft": "#DDF3E4",
        "warning-soft": "#FFF4E5",
        "danger-soft": "#FEECEC",
        fact: "#15572E",
        ai: "#6338E8",
        danger: "#DC4545",
        warning: "#7A4100",
        "warning-accent": "#F59E42",
        success: "#15572E",
      },
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "monospace"],
        serif: ["var(--font-fraunces)", "Georgia", "Cambria", "serif"],
      },
      borderRadius: {
        DEFAULT: "8px",
      },
    },
  },
  plugins: [],
};

export default config;
