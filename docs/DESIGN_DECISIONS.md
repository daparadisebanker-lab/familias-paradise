# Design decisions

Decisions taken on top of DESIGN_GUIDE.md, newest sections last. Each section says what changed and why.

## Premium pass — staff (10 Dec 2026)

- **One row for the staff frame.** `StaffShell` puts the bar, the navigation and the page inside the same 1200 px row, with 24 px gutters on a phone and 48 px from `lg` (`STAFF_ROW`, `STAFF_GUTTER`). Every staff `<main>` uses `px-6 lg:px-12`, so the left edges line up at every width. Reading-width pages (Respuestas, 880 px) keep their left edge and stop earlier on the right.
- **Current page.** The navigation link of the page in view carries `aria-current="page"` and a 2 px underline at 6 px offset. The area layout persists across navigations, so the current path comes from a small client list (now `StaffNav`, `usePathname`; DESIGN_GUIDE §14 «Navigation»); it is the only client code the shell adds besides the live layer. The right-hand label is dropped where it repeated the area (Docentes, Dirección).
- **Navigation never wraps.** One row; on a phone it scrolls sideways (44 px targets, inset focus ring so the scroller does not clip it). *Replaced by DESIGN_GUIDE §14 (v2): a bottom bar on a phone, a wrapping row from 600 px.*
- **Capture is one bar (V07).** The section and day sit in the bar's right slot (`[data-capture-bar]`, now on the threshold of the capture room, DESIGN_GUIDE §14; the page-wide night theme is gone). Under 360 px the bar holds only the section; the close time stays in the footer.
- **Panel coverage marks.** Stage yellow is not a status. Each mark has a cue that is not colour (WCAG 1.4.1): ready = jade tint with a 12 px stroke tick; draft in preparation = paper, muted initials, no edge; hard week = night fill; missing = the one 1 px outline; absent = struck initials. The legend shows all five. Sections line up on two right edges: the full width and the left column.
- **Review.** The family preview is shown whole: the desktop detail column is sticky and scrolls on its own. With no question the preview shows the mono line «Sin pregunta todavía», never an empty night block. Arrow keys are drawn as 12 px stroke arrows (DM Mono has no ↑ ↓). The phone detail's action bar is `sticky bottom-0`, like the list's. The bulk approval result takes the bulk button's place, so nothing above the list moves (layout shift 0.059 → 0.0014, input-excluded). State labels and checks change colour in 150 ms; compact block actions fade when disabled in 150 ms.
- **Serif is a voice, not a control.** Text fields (the review's edit fields, the student's writing surface) are in the interface face; the preview beside them shows the serif. Quoted moments in the review table stay serif pending a guide decision. Summary figures (admin counts, review totals) stay serif as §2 allows.
- **Admin.** Page headlines in serif like every other staff page; counts agree in number («1 vínculo por verificar»).
- **On-scale sizes.** Classes the theme reset drops (`size-5`, `pl-5`, `pb-32`, `h-11`) became on-scale values (`size-6`, `pl-6`, sticky bar, `h-[44px]`).
- **One meter.** The capture screen uses the shared honest meter (`@/lib/audio/level-meter`) with the family reply's 24 bars; at 320 px the oldest bars give way, the newest stay beside the stop button.
- **No-break spaces.** Staff and student screens show section names through `formatSection` and join «semana N» / «Sem N» with `NBSP`; weekday labels are cut from formatted dates on any space, so the no-break formatters do not break them.

## Premium pass — family and shared (10 Dec 2026)

1. **Fonts re-subset** (`a597a7e`). Cormorant, Hanken and DM Mono cut to Latin-1, general punctuation, € ™ − and ↑ ↓, with only kern, liga, calt, lnum, tnum, pnum, frac, case, locl and ccmp; hinting dropped (only DM Mono had it). U+202F maps to the thin space (or NBSP), since the sources lack it. Rebuild with `scripts/fonts/subset.py`. Faces −38 KB in all; the family window page went from 293.5 to 266.5 KB before the photo (fonts 120 → 92 KB).
2. **Print** (`76c4e34`, `f1b2f4f`). A4 with 16 mm margins and a white page. The imagotype heads the page as a background image of the print rule only (the screen never fetches it). The night block becomes night text under a 1 px night rule, inset like the other hairlines. Actions, links, audio and «Ver las … ventanas» are hidden through `data-print="hide"`. Eyebrow rules print (`print-color-adjust: exact`). The shutters and mullions are hidden; the photo is contained and at most 90 mm high. Sections and the footer do not break; orphans and widows are 3.
3. **Line breaking** (`76c4e34`). `text-wrap: pretty` on running text; `balance` on headings and the serif voice.
4. **Hanging «** (`a0eeafb`). `.hang-quote` is −0.43em (italic «) and `.hang-quote-roman` is −0.47em (roman), from the advances in the vendored faces. The next letter sits within 0.5 px of the margin at 24, 30 and 38 px, at 390 and 320 px. There is no optical offset on the 76 px name. The left side-bearings differ (V 0, M .028em, T and B .039em), so one −0.03em would push the V past the margin.
5. **No-break spaces** (`64d0ef2`). `src/lib/format` joins «4:00 p. m.», «Mié 19 may», «Sem 12» and «17–21 may» with U+00A0. `formatSection` does the same for «4.º B» and «Sala de 4 años». `tieShortWords` keeps y/a/o/e/u with the next word in fixed copy (states, footers, notes, the night line). `formatLongDate` keeps plain spaces because it feeds the message templates.
6. **Window motion** (`76c4e34`). The mullion cross now sits above the shutters, so a closed window reads as a window, as on `/e`. Shutters run 1 s, `cubic-bezier(.5,0,.15,1)`, starting at .3 s. The rise is 600 ms over 12 px, at 850/910/970 ms. `tokens.css` and the DESIGN_GUIDE §4 code block were updated (values only). Measured at 390 px:
   - 1× CPU: the shutters clear at 1329 ms (was 1405); the last movement ends at 1480 ms (was 1606); the rise starts at 88 % open.
   - 4× CPU: the shutters clear at 1529 ms (was 1548).
   - Every run: CLS 0. No rAF gap over 20 ms during the opening at 1× or 4×. The only gap, under 4× CPU + slow 4G, is the hydration task that was already there (133 ms, was 149).
   - Reduced motion and the once-per-visit behaviour are unchanged.
7. **Pressed and focus** (`76c4e34`). `transition-state` covers colour, background, border, decoration colour, opacity and scale, at 150 ms on the token curve. It never transitions the outline, and an unlayered `:focus-visible` rule enforces that on staff screens too. Button, Chip, the audio button, the filter chips and links get an active surface and scale .98; the 128 px mic gets .96. No tap highlight.
8. **Loading** (`76c4e34`). `LoadingState` appears after 400 ms with a 150 ms fade (no fade under reduced motion). The dead `.fp-rise-done` rule is gone. The reply's `ease-out` is now the token curve.
9. **Honest meter** (`f88d5af`). `@/lib/audio/level-meter` (`startLevelMeter`, `METER_FLOOR`) measures time-domain RMS on a dB scale with a fast attack and slow release. It draws one bar per 90 ms, 24 bars, newest on the right, written to the DOM. At 4× CPU it costs 20 style recalcs and 47 ms of script per 2 s (was 120 and 187 ms). Under reduced motion the bars hold the latest level and refresh once a second. Shared with the capture screen (`aa9d60a`).
10. **Hero framing** (`76c4e34`). The hero only ever holds the week's photo, so it is `object-cover` at `var(--focal, 50% 40%)`. Drawings already sit `contain` on paper in their own slot. No focal-point field exists in the data, so none was added.
11. **Family typography** (`a0eeafb`):
    - Thread rows are `py-4`.
    - NightBlock has a `voice`: italic only for something said. The thread pattern and the Early Years task are roman.
    - The student's own words on home are italic with «» (`drafted_by = student`).
    - Global Secondary «Una línea de su tutor» is Cormorant 600 24/1.2, followed by the signature row.
    - Eyebrow gaps are 16 px in sections and 12 px inside paper, jade and night blocks.
    - One stage tag everywhere: an 8 px square with no radius, then mono uppercase at .06em, 12 px under the name.
    - Home hairlines are inset, as in the reference rows.
    - The back arrow and the mic are inline SVGs with a 2 px stroke in `currentColor` (`Icons.tsx`).
12. **Home subtraction** (`a0eeafb`). Each child's serif name links to the latest window. When the next window arrives is said once, in the footer. «Ver la última ventana» is gone and «Ver las N ventanas» stays as the quiet link. A primary action appears only when this week's window has arrived, and there is one.
13. **Spacing guard** (`07d312f`). `tests/design/spacing.test.ts` reads the spacing keys from `globals.css` and lists every spacing or size class with another key. It has a `PENDING` set, which is empty. The radios and checkboxes that used `size-5` are now `size-6`. No staff file offends.
14. **App icon** (`f04aa4e`). A neutral closed window: night, with the cream cross on night-soft panes. Ships as SVG plus PNGs (apple-touch-icon 180, manifest 192/512 and maskable 512) rendered with Chromium. `themeColor` is unchanged, and there is still no OG image.
15. **Imagotype on the doors** (`a0eeafb`, `f1b2f4f`). The imagotype is 40 px high, with alt «Paradise International College», on `/entrar`, `/e/[token]` and the 404. It is `loading="lazy"` because the root not-found tree travels with every page and React would otherwise preload it on the window. Page weight before the photo: `/entrar` 274 → 257 KB, `/e` 243 → 236 KB, 404 239 → 231 KB.
16. **E-mail preheader** (`18b144a`). It now leads with the child: «La ventana de esta semana de {nombres} ya está lista.» The WhatsApp wording is unchanged, because changing it needs Meta re-approval.

## Interface typeface setting (10 Dec 2026)

The interface face is one setting in `src/app/typeface.ts`, not a hard-coded family.

- `interface`: `"hanken"` (Hanken Grotesk, the stand-in the guide shipped with; the committed value) or `"uncut"` (Uncut Sans, the brand typeface, SIL OFL 1.1).
- `ordinals`: where «º» and «ª» come from when the interface is Uncut Sans, which has neither. `"derived"`: drawn from Uncut's own «o» and «a» at 62 %, tops level with its superior figures, each taken from the next heavier master so the strokes match (`scripts/fonts/uncut.py`; the files are renamed «Uncut Sans Paradise», as the OFL asks of a modified version). `"hanken"`: Hanken's pair from a file holding only those two characters (about 0.7 KB per weight), placed ahead of Uncut in the stack.
- `<html data-typeface data-ordinals>` points `--font-interface` at the chosen face (`globals.css`); every family is declared, and the browser downloads only the faces a page uses. E-mail takes its font stack from the same file.
- `tests/e2e/typeface.e2e.mjs` asks the browser which font painted each interface text holding «º» or «ª» (family, staff and office pages), and fails if any other font drew them.

Measured, each setting built and run through the whole browser suite:

| Setting | «º ª» painted in | Window page before the photo | Browser checks |
|---|---|---|---|
| Hanken | Hanken Grotesk | 267 KB | all pass |
| Uncut, derived | Uncut Sans Paradise | 274 KB | all pass |
| Uncut, Hanken ordinals | Hanken Grotesk | 279 KB | typeface and weekly loop pass |

## Decided by the school (10 Dec 2026)

- **Interface typeface: Uncut Sans, with derived «º» «ª».** `src/app/typeface.ts` now reads `interface: "uncut"`, `ordinals: "derived"`. Window page before the photo: 275 KB.
- **Stage mark.** The stage tag uses the school's stepped stage mark at 10 px, drawn inline (`NameBlock.tsx`). Plain squares stay the pass/fail marks of staff tools.
- **Only the newest window opens.** `loadWindow` returns `isLatest`; older windows in the thread render open. Tested in `tests/family/data.test.ts` and the weekly loop.
- **The shutters wait for the photo.** The window arrives with `data-wait`, which pauses the shutters and the name block; `WindowHero` releases it when the photo has decoded, or after 600 ms. Never with reduced motion or on a return visit.
- **Not taken: the photo settle.** A 103 % → 100 % scale behind the shutters adds decoration and an animated layer on slow phones; the guide keeps one animation.

## Wordmark (11 Dec 2026)

- **«Familias Paradise» replaces the typed «Paradise» in every top bar.** It is drawn inline from outlines (`<Wordmark />`, stacked, 28 px), so it needs no request, causes no layout shift and follows `currentColor` onto night. The doors keep the imagotype (15). Window page before the photo: 283 → 289 KB. The outlines travel in the HTML, in the RSC payload and in the root error boundary's chunk. The one-line form lives in its own module, so it is not shipped with the bar.
- **Typeface: Montserrat.** The imagotype's logotype is Montserrat (DESIGN_GUIDE §2, Wordmark, records the evidence), so the wordmark is set in it. «Familias» is Regular, untracked; «Paradise» is Bold, +7/1000 em, both fitted to the imagotype. A first pass in Uncut Sans (Medium / Bold) was replaced. The font files live in `scripts/brand/fonts/` and are never served. The minimum sizes went up one step (stacked 22 px, horizontal 11 px), because Montserrat Regular is lighter.
- **Night lockup in white.** `familias-con-imagotipo-noche` uses the official white imagotype unchanged, with white words and hairline. Token cream beside the mark's white read as a second colour.

## Staff Paradise (24 Dec 2026)

- **Two names, one brand.** The owner asked for the team's side to be «Staff Paradise» with a subtitle per team. One app, one sign-in and one database stay as they are; the name, mark, icon and subtitle change with the person's role.
- **Code e-mail.** Its subject says «Paradise», because one template serves both portals.

## «Momento de la semana» (11 Dec 2026)

- **The weekly piece is renamed «Momento de la semana»** in every family, student and staff text, message and doc (owner's brief; rule, agreement and the two names not chosen in DESIGN_GUIDE §6, «El nombre»). The entries above quote the copy of their day («ventana», «Ver las … ventanas», the preheader in 16); today the same places say «Momento», «Ver los … Momentos», «El Momento de esta semana de {nombres} ya está listo.».
- **The shutters and the window-shaped app icon stay** as visuals only; no text explains them. Sentences built on the metaphor («se abre», «persianas») were rewritten.
- **The WhatsApp templates `ventana_semana` and `ventanas_semana` changed** and need Meta re-approval (DELIVERY §3). Their names, the URLs, tables and change kinds keep `ventana`/`window`.
- **«herramientas» is gone from family reading**: the parts are «espacios», each named by what it gives. `tests/e2e/family-words.e2e.mjs` fails if a family or student page shows «ventana» or «herramienta» as text.
