/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Aptos", "Segoe UI", "sans-serif"],
        display: ["Bahnschrift", "Aptos", "Segoe UI", "sans-serif"]
      },
      colors: {
        ink: "#18201b",
        field: "#f6f3ec",
        moss: "#43614b",
        copper: "#b86d45",
        clay: "#d8bca3",
        steel: "#49616f"
      },
      boxShadow: {
        panel: "0 16px 40px rgba(24, 32, 27, 0.08)"
      }
    }
  },
  plugins: []
};
