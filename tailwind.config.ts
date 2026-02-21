import type { Config } from "tailwindcss";

export default {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        paper: "#f7f3e9",
        ink: "#102018",
        accent: "#ef7b45",
        accent2: "#14532d",
      },
    },
  },
  plugins: [],
} satisfies Config;
