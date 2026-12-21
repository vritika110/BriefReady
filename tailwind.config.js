/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'Segoe UI', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      colors: {
        ink: {
          900: '#0F172A',
          800: '#1E293B',
          700: '#334155',
        },
        brand: {
          50: '#F0F9FF',
          100: '#E0F2FE',
          500: '#0EA5E9',
          600: '#0284C7',
          700: '#0369A1',
        },
      },
      keyframes: {
        highlightPulse: {
          '0%, 100%': { boxShadow: '0 0 0 0 rgba(14, 165, 233, 0)' },
          '35%': { boxShadow: '0 0 0 4px rgba(14, 165, 233, 0.45)' },
        },
      },
      animation: {
        'highlight-pulse': 'highlightPulse 1.1s ease-out',
      },
    },
  },
  plugins: [],
};
