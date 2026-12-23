import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class"],
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        // Identidade SOServices: azul-marinho (antigo blue) e rosa (antigo purple/indigo/violet)
        blue: { 50: "#f1f4f9", 100: "#e2e8f1", 200: "#c4cfe0", 300: "#97a8c4", 400: "#5f7399", 500: "#34476a", 600: "#222B3D", 700: "#1a2334", 800: "#141b29", 900: "#0e131d" },
        indigo: { 50: "#fff1f4", 100: "#ffe0e7", 200: "#ffc2d0", 300: "#ff93aa", 400: "#f65a80", 500: "#f03b67", 600: "#EB1950", 700: "#c8143f", 800: "#a3123a", 900: "#7d0f2e" },
        purple: { 50: "#fff1f4", 100: "#ffe0e7", 200: "#ffc2d0", 300: "#ff93aa", 400: "#f65a80", 500: "#f03b67", 600: "#EB1950", 700: "#c8143f", 800: "#a3123a", 900: "#7d0f2e" },
        violet: { 50: "#fff1f4", 100: "#ffe0e7", 200: "#ffc2d0", 300: "#ff93aa", 400: "#f65a80", 500: "#f03b67", 600: "#EB1950", 700: "#c8143f", 800: "#a3123a", 900: "#7d0f2e" },
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        chart: {
          "1": "hsl(var(--chart-1))",
          "2": "hsl(var(--chart-2))",
          "3": "hsl(var(--chart-3))",
          "4": "hsl(var(--chart-4))",
          "5": "hsl(var(--chart-5))",
        },
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
};

export default config;
