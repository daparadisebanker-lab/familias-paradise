/**
 * The capture screen is the one staff screen in the night theme (DESIGN_GUIDE §5: used in a
 * classroom, one hand, glanceable). It renders inside the shared StaffShell, so the shell is
 * switched to night only while this screen is on the page, without touching the shared
 * layout. Token values only.
 */
export const NIGHT_THEME_CSS = `
html:has([data-capture-screen]),
html:has([data-capture-screen]) body { background: var(--night); }
div:has(> div > [data-capture-screen]) { background: var(--night); color: var(--on-night); }
div:has(> div > [data-capture-screen]) > header .text-muted { color: var(--on-night-muted); }
div:has(> div > [data-capture-screen]) > nav { border-color: var(--night-soft); }
div:has(> div > [data-capture-screen]) > div { max-width: 560px; }
div:has(> div > [data-capture-screen]) :focus-visible { outline-color: var(--on-night); }`;
