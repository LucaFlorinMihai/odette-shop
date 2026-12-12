/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./src/**/*.{js,jsx,ts,tsx}",
  ],
  theme: {
    extend: {
      // Culorile configuratorului de tort (src/configurator); royal = navy-ul brandului
      colors: {
        royal: { DEFAULT: '#1e3a8a', dark: '#172e6e' },
        crimson: { DEFAULT: '#B21D2B' },
        studio: '#F4F6F9',
        ink: '#111827',
        slate2: '#64748B',
        line: '#E2E8F0',
      },
      fontFamily: {
        // Every `font-serif` heading uses Playfair Display (self-hosted, see root.jsx)
        serif: ['"Playfair Display Variable"', 'Georgia', 'serif'],
      },
      keyframes: {
        'slide-up': {
          '0%': { transform: 'translateY(100%)', opacity: '0' },
          '100%': { transform: 'translateY(0)', opacity: '1' }
        }
      },
      animation: {
        'slide-up': 'slide-up 0.3s ease-out'
      }
    },
  },
  plugins: [],
}