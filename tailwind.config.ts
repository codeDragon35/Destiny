import type { Config } from "tailwindcss";

export default {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        display: ["var(--font-display)", "Georgia", "serif"],
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
      },
      colors: {
        // Route-map design system: white ground, signage blue for structure,
        // signal orange for action, go-green for what is done. Token names are
        // kept from the old theme so every page restyles from this one place.
        paper: "#FFFFFF",
        surface: "#F2F2EF",
        cream: "#FFFFFF",
        ink: "#16181B",
        forest: "#123F7A",
        clay: "#C24E0C",
        sage: "#1E8C5A",

        neutral: {
          100: "#F7F7F5",
          200: "#ECECE8",
          300: "#D9DAD6",
          400: "#B5B7B3",
          500: "#8E918D",
          600: "#6B6E6B",
          700: "#4E514F",
          800: "#343736",
          900: "#1F2121",
        },
        accent: {
          100: "#FFF1E6",
          200: "#FFDCC2",
          300: "#FFBE8F",
          400: "#F79A55",
          500: "#E2702A",
          600: "#A8410A",
          700: "#863308",
          800: "#5E2406",
          900: "#3D1704",
        },
        leaf: {
          100: "#E7F6EE",
          200: "#CBEBD9",
          300: "#A5DBBE",
          400: "#6FC197",
          500: "#3BA572",
          600: "#1E8C5A",
          700: "#16704A",
          800: "#0F5237",
          900: "#093524",
        },
      },
      borderRadius: {
        // Signage corners: small and firm, larger only for the big photo panels.
        sm: "4px",
        md: "8px",
        lg: "16px",
      },
      boxShadow: {
        sm: "0 1px 2px rgba(22,24,27,0.08)",
        md: "0 2px 8px rgba(22,24,27,0.10)",
        lg: "0 10px 30px rgba(22,24,27,0.16)",
      },
    },
  },
  plugins: [],
} satisfies Config;
