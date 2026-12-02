/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'Segoe UI', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'Consolas', 'monospace'],
      },
      colors: {
        ink: {
          950: '#070a10',
          900: '#0b0f17',
          850: '#0f1520',
          800: '#131a27',
          750: '#182031',
          700: '#1f293b',
          600: '#2a3549',
        },
        // Status palette (reserved for state, always paired with icon + label)
        ok: '#0aac23',
        okText: '#3ddc5a',
        warn: '#fbb315',
        crit: '#dc3c3d',
        critText: '#f2696a',
        // Categorical series (dark-mode steps)
        s1: '#338ced',
        s2: '#e76624',
        s3: '#00a888',
        accent: '#6d8cff',
      },
      boxShadow: {
        card: '0 1px 0 0 rgba(255,255,255,0.03) inset, 0 8px 24px -12px rgba(0,0,0,0.6)',
      },
      keyframes: {
        shimmer: { '100%': { transform: 'translateX(100%)' } },
        ping2: { '75%, 100%': { transform: 'scale(2.2)', opacity: '0' } },
      },
      animation: {
        shimmer: 'shimmer 1.6s infinite',
        ping2: 'ping2 1.8s cubic-bezier(0,0,0.2,1) infinite',
      },
    },
  },
  plugins: [],
}
