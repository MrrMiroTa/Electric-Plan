/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        bg: 'var(--bg)',
        panel: 'var(--panel)',
        ink: 'var(--ink)',
        muted: 'var(--muted)',
        line: 'var(--line)',
        soft: 'var(--soft)',
        accent: 'var(--accent)',
        'accent-soft': 'var(--accent-soft)',
        bar: 'var(--bar)',
      },
      boxShadow: { card: 'var(--shadow)' },
      fontFamily: {
        sans: ['Inter', '"Segoe UI"', 'system-ui', '-apple-system', '"Noto Sans Khmer"', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
