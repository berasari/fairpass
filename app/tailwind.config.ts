import type { Config } from "tailwindcss";
export default {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: { ink: "#060a18", panel: "#0d1329", edge: "#1c2547", volt: "#6d5dfc", azure: "#3b82f6", cyan2: "#22d3ee" },
      fontFamily: { display: ["var(--font-display)", "sans-serif"], sans: ["var(--font-body)", "system-ui", "sans-serif"] },
      keyframes: { floaty: { "0%,100%": { transform: "translateY(0)" }, "50%": { transform: "translateY(-8px)" } }, rise: { from: { opacity: "0", transform: "translateY(12px)" }, to: { opacity: "1", transform: "none" } } },
      animation: { floaty: "floaty 7s ease-in-out infinite", rise: "rise .5s ease-out both" },
    },
  },
  plugins: [],
} satisfies Config;
