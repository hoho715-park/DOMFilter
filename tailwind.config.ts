import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{js,ts,jsx,tsx,mdx}", "./components/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        base: {
          bg: "#0B0F14",
          panel: "#11161D",
          panel2: "#161C25",
          border: "#232B36",
          text: "#E6EAF0",
          muted: "#8B97A8",
        },
        accent: {
          teal: "#2DD4BF",
          amber: "#F5A623",
          violet: "#A78BFA",
          coral: "#FF6B6B",
        },
      },
      fontFamily: {
        mono: ["IBM Plex Mono", "ui-monospace", "SFMono-Regular", "monospace"],
        sans: ["Inter", "ui-sans-serif", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};

export default config;
