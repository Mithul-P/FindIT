/** @type {import('tailwindcss').Config} */
// Every colour the app uses points at a CSS variable (see src/theme.css),
// so the whole look can be re-themed from one place without touching pages.
const shades = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];
const v = (name) => `rgb(var(--c-${name}) / <alpha-value>)`;
const scale = (family) => Object.fromEntries(shades.map((s) => [s, v(`${family}-${s}`)]));

export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        white: v("white"),
        slate: scale("slate"),
        brand: scale("brand"),
        emerald: scale("emerald"),
        red: scale("red"),
        amber: scale("amber"),
        indigo: scale("indigo"),
        lost: v("lost"),
        found: v("found"),
        sun: { DEFAULT: v("sun"), deep: v("sun-deep") },
        navy: v("navy"),
      },
      fontFamily: {
        sans: ["var(--font-body)", "ui-sans-serif", "system-ui", "sans-serif"],
        display: ["var(--font-display)", "var(--font-body)", "ui-sans-serif", "sans-serif"],
      },
      borderRadius: {
        // controls 8-10, cards 14, panels 20 (unslop radius scale)
        lg: "8px",
        xl: "10px",
        "2xl": "14px",
        "3xl": "20px",
      },
    },
  },
  plugins: [],
};
