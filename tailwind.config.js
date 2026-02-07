/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        app: {
          950: '#05070d',
          900: '#0b1220',
          850: '#111a2f',
        },
      },
      boxShadow: {
        focus: '0 0 0 1px rgba(56, 189, 248, 0.4), 0 10px 30px rgba(2, 6, 23, 0.45)',
      },
    },
  },
  plugins: [],
}
