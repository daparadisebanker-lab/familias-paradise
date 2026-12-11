// Familias Paradise — Tailwind theme extension (v1). Mirrors design/tokens.css.
// Usage (tailwind.config.ts): theme: { extend: familiasTheme }
export const familiasTheme = {
  colors: {
    ground: '#F1ECE0',
    paper: '#FAF7EF',
    night: { DEFAULT: '#28282B', soft: '#3A3A3E' },
    muted: '#5A5D61',
    'on-night-muted': '#DAD6CB',
    line: '#D8D3C5',
    alert: { bg: '#FBE9C8', ink: '#4A2F00' },
    danger: '#A82A2F',
    ey: { DEFAULT: '#75BC9C', tint: '#A9D6C1', deep: '#1F4A38' },
    gp: { DEFAULT: '#E34B50', tint: '#F0A9A6', deep: '#A82A2F' },
    gs: { DEFAULT: '#F5B560', tint: '#FAD9A8', deep: '#6B4300' },
    stage: { DEFAULT: 'var(--stage)', tint: 'var(--stage-tint)', deep: 'var(--stage-deep)' },
  },
  fontFamily: {
    voice: ['var(--font-voice)', 'Georgia', 'serif'],
    ui: ['var(--font-ui)', 'system-ui', 'sans-serif'],
    mono: ['var(--font-mono)', 'ui-monospace', 'monospace'],
  },
  fontSize: {
    11: '11px', 12: '12px', 14: '14px', 16: '16px', 20: '20px', 24: '24px',
    30: '30px', 38: '38px', 48: '48px', 60: '60px', 76: '76px', 96: '96px', 128: '128px',
  },
  spacing: { 1: '4px', 2: '8px', 3: '12px', 4: '16px', 6: '24px', 8: '32px', 12: '48px', 16: '64px', 24: '96px' },
  borderRadius: { panel: '24px', block: '14px', pill: '999px', mark: '2px', none: '0', full: '9999px' },
  transitionTimingFunction: { paradise: 'cubic-bezier(.2, 0, 0, 1)', shutter: 'cubic-bezier(.5, 0, .15, 1)' },
  transitionDuration: { state: '150ms' },
} as const;
