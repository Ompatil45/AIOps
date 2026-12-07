import type { Config } from 'tailwindcss'

export default {
  content: ['./src/**/*.{ts,tsx}'],
  theme: { extend: {
    fontFamily: { sans: ['var(--font-sans)'], mono: ['var(--font-mono)'] },
    colors: Object.fromEntries(['bg', 'surface', 'raised', 'text', 'muted', 'line', 'brand', 'ok', 'warn', 'critical', 'info'].map((token) => [token, `var(--${token})`])),
  } },
  plugins: [],
} satisfies Config
