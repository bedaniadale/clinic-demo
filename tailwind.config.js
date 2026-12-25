/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#17323a',
        muted: '#51656b',
        line: '#dbe5e4',
        paper: '#f3f7f6',
        shut: '#e9efee',
        brand: { DEFAULT: '#145a5f', dark: '#0d4347', soft: '#e0eeed' },
        alert: { DEFAULT: '#b3261e', soft: '#fdecea' },
        warm: { DEFAULT: '#7a4b00', soft: '#fdf1d7' },
        good: { DEFAULT: '#2b6a1c', soft: '#e5f3df' },
      },
      fontFamily: { sans: ['"Nunito Sans Variable"', 'Segoe UI', 'system-ui', 'sans-serif'] },
      fontSize: { sm: ['0.875rem', '1.3rem'] },
      boxShadow: { lift: '0 1px 2px rgb(23 50 58 / 0.08)', pop: '0 18px 50px -12px rgb(23 50 58 / 0.35)' },
      screens: { xs: '420px' },
    },
  },
  plugins: [],
}
