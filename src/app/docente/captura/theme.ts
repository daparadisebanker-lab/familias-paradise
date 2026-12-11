/**
 * The capture screen is the one staff screen in the night theme (DESIGN_GUIDE §5: used in a
 * classroom, one hand, glanceable). It renders inside the shared StaffShell, so the shell is
 * switched to night only while this screen is on the page, without touching the shared
 * layout. The shell's rows narrow to the 560 px capture column, and the page's
 * `[data-capture-bar]` (section and day) sits in the bar's right slot, as in V07: one bar.
 * Token values only.
 */
const SHELL = "[data-staff-shell]:has([data-capture-screen])";
export const NIGHT_THEME_CSS = `
html:has([data-capture-screen]),
html:has([data-capture-screen]) body { background: var(--night); }
${SHELL} { background: var(--night); color: var(--on-night); }
${SHELL} > nav { border-color: var(--night-soft); }
${SHELL} > div, ${SHELL} > nav > ul { max-width: 560px; }
${SHELL} > div > header, ${SHELL} > nav > ul { padding-inline: var(--s-24); }
${SHELL} :focus-visible { outline-color: var(--on-night); }
${SHELL} [data-live-status] * { color: var(--on-night-muted); }
[data-capture-bar] {
  position: absolute; top: 0; height: 56px; display: flex; align-items: center;
  right: max(var(--s-24), calc((100% - 560px) / 2 + var(--s-24)));
}`;
