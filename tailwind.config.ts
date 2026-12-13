import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        jip: {
          blue: "#0f14b6",
          blueDark: "#0a0e86",
          deep: "#07053d",
          header: "#000295",
          link: "#1a2fd6",
          gold: "#c9a227",
          goldDark: "#8a6a0e",
          goldBright: "#f5c518",
          goldText: "#f1d27a",
          goldSoft: "#f7efd2",
          navBg: "#fbefc4",
          blueSoft: "#eceefc",
          blueSoftHover: "#c9cef7",
          indigo: "#221864",
          outer: "#e6e6fa",
          ink: "#1d1d2b",
          muted: "#5d5f73",
          cardLine: "#e4e2ec",
        },
      },
      fontFamily: {
        display: ["var(--font-montserrat)", "Montserrat", "Arial", "Helvetica", "sans-serif"],
        serif: ["var(--font-noto-serif)", "Noto Serif", "Georgia", "serif"],
      },
    },
  },
  plugins: [],
};

export default config;
