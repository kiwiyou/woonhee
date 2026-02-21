import type { Config } from "tailwindcss";

export default {
  content: ["./src/**/*.{ts,tsx}"],
  plugins: [],
  theme: {
    extend: {
      colors: {
        accent: "#ef7b45",
        accent2: "#14532d",
        ink: "#102018",
        paper: "#f7f3e9",
      },
    },
  },
} satisfies Config;
