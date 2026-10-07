/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: { sans: ['Manrope', 'ui-sans-serif', 'system-ui', 'Segoe UI', 'Roboto', 'sans-serif'] },
      colors: {
        navy: { 950: '#050d1f', 900: '#0a1a3a', 800: '#0f2552', 700: '#17356f', 600: '#1f4690' },
        brand: { 300: '#8dbbff', 400: '#5aa0ff', 500: '#2f7df0', 600: '#1d63d6', 700: '#174fb0' },
      },
      boxShadow: { glass: '0 8px 32px rgba(3, 10, 30, 0.35)' },
    },
  },
  plugins: [],
}
