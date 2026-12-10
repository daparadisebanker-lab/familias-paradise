# Design decisions

Decisions taken on top of DESIGN_GUIDE.md, newest sections last. Each section says what changed and why.

## Premium pass — staff (10 Dec 2026)

- **One row for the staff frame.** `StaffShell` puts the bar, the navigation and the page inside the same 1200 px row, with 24 px gutters on a phone and 48 px from `lg` (`STAFF_ROW`, `STAFF_GUTTER`). Every staff `<main>` uses `px-6 lg:px-12`, so the left edges line up at every width. Reading-width pages (Respuestas, 880 px) keep their left edge and stop earlier on the right.
- **Current page.** The navigation link of the page in view carries `aria-current="page"` and a 2 px underline at 6 px offset. The area layout persists across navigations, so the current path comes from a small client list (`StaffNavLinks`, `usePathname`); it is the only client code the shell adds. The right-hand label is dropped where it repeated the area (Docentes, Dirección).
- **Navigation never wraps.** One row; on a phone it scrolls sideways (44 px targets, inset focus ring so the scroller does not clip it).
- **Capture is one bar (V07).** The section and day sit in the bar's right slot (`[data-capture-bar]`, placed by the capture night theme). Under 360 px the bar holds only the section; the close time stays in the footer.
- **Panel coverage marks.** Stage yellow is not a status. Each mark has a cue that is not colour (WCAG 1.4.1): ready = jade tint with a 12 px stroke tick; draft in preparation = paper, muted initials, no edge; hard week = night fill; missing = the one 1 px outline; absent = struck initials. The legend shows all five. Sections line up on two right edges: the full width and the left column.
- **Review.** The family preview is shown whole: the desktop detail column is sticky and scrolls on its own. With no question the preview shows the mono line «Sin pregunta todavía», never an empty night block. Arrow keys are drawn as 12 px stroke arrows (DM Mono has no ↑ ↓). The phone detail's action bar is `sticky bottom-0`, like the list's. The bulk approval result takes the bulk button's place, so nothing above the list moves (layout shift 0.059 → 0.0014, input-excluded). State labels and checks change colour in 150 ms; compact block actions fade when disabled in 150 ms.
- **Serif is a voice, not a control.** Text fields (the review's edit fields, the student's writing surface) are in the interface face; the preview beside them shows the serif. Quoted moments in the review table stay serif pending a guide decision. Summary figures (admin counts, review totals) stay serif as §2 allows.
- **Admin.** Page headlines in serif like every other staff page; counts agree in number («1 vínculo por verificar»).
- **On-scale sizes.** Classes the theme reset drops (`size-5`, `pl-5`, `pb-32`, `h-11`) became on-scale values (`size-6`, `pl-6`, sticky bar, `h-[44px]`).
- **One meter.** The capture screen uses the shared honest meter (`@/lib/audio/level-meter`) with the family reply's 24 bars; at 320 px the oldest bars give way, the newest stay beside the stop button.
- **No-break spaces.** Staff and student screens show section names through `formatSection` and join «semana N» / «Sem N» with `NBSP`; weekday labels are cut from formatted dates on any space, so the no-break formatters do not break them.
