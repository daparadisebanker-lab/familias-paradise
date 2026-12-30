# Familias Paradise — Design Guide v1

The standard for every screen in the Familias Paradise ecosystem. It was set by the weekly piece, the «Momento de la semana» (see «El nombre» in §6; code, URLs and tables keep the older `window`/`ventana`). Any model or developer extending the product reads this first, then opens the reference screens in `design/reference/`.

Interface language is Spanish (Peru), formal address ("usted"). This guide is in English; all UI copy examples are in Spanish and should be used as written.

---

## 1. The idea in one paragraph

A school's digital layer usually looks like software: cards, badges, dashboards, notifications. Familias Paradise looks like a letter from someone who knows your child. Every screen has one person speaking, one thing to understand and one thing to do. Typography tells you who is speaking, colour tells you which child is being spoken about, and the only thing that moves is the shutters opening over the photo.

Five tests a screen must pass before it ships:

1. **One voice.** Can you say who is speaking in each block (tutor, child, family, school record, interface)?
2. **One action.** Is there exactly one primary action?
3. **A fact, not an adjective.** Does every statement about a child rest on something that was seen, with a date and a source?
4. **Signature.** Is there one element that could only belong to this product (the shuttered photo, the dinner question, the child's name at 76 px)?
5. **Subtraction.** If you remove any element, is something lost? If not, remove it.

---

## 2. Tokens

Use `design/tokens.css` (CSS variables) or `design/tailwind-theme.ts` (Tailwind `theme.extend`). Never hard-code a value that has a token.

### Colour

| Token | Hex | Use |
|---|---|---|
| `--ground` | `#F1ECE0` | Page background (cream) |
| `--paper` | `#FDFBF6` | Raised surface: quote block, preview panel |
| `--night` | `#28282B` | Text, primary button, the inverted "night" block |
| `--night-soft` | `#3A3A3E` | Surface on night (teacher capture viewfinder) |
| `--muted` | `#5A5D61` | Secondary text, metadata |
| `--on-night-muted` | `#DAD6CB` | Secondary text on night |
| `--line` | `#DFD9CB` | Hairline dividers only |
| `--edge` | `#8A8475` | The edge of a field (3:1) |
| `--alert-bg` / `--alert-ink` | `#FBE9C8` / `#4A2F00` | Needs-attention blocks |
| `--danger` | `#A82A2F` | Flag text ("Por revisar"), hover on links |

Stage colours. One stage colour per screen, chosen by the child's stage:

| Stage | Accent | Tint | Deep |
|---|---|---|---|
| Early Years (jade) | `#75BC9C` | `#A9D6C1` | `#1F4A38` |
| Global Primary (red) | `#E34B50` | `#F0A9A6` | `#A82A2F` |
| Global Secondary (yellow) | `#F5B560` | `#FAD9A8` | `#6B4300` |

Rules:

- Surfaces are separated by contrast (ground / paper / night) and lifted by light. No borders around cards. Shadows, sheens and the pattern come only from the tokens below; never write one by hand.

### Depth and material (24 Dec 2026, the owner's direction)

One warm light from above. An object takes one level and nothing else:

| Level | Token | Utility | Use |
|---|---|---|---|
| Well | `--shadow-well` | `surface-well` | Inside a field (with the `edge` border, 3:1) |
| Control | `--shadow-control` | `surface-control` (night), `surface-button` (paper) | Buttons, chips, segments, timetable cells, calendar leaves |
| Raised | `--shadow-raised` | `surface-paper`, `surface-night` | Panels resting on the page |
| Float | `--shadow-float` | in the kits | The side rail, the dock, the lesson running now |
| Sheet | `--shadow-sheet` | `surface-sheet` | A dialog over the page, with the page blurred behind |

- **On night** raised objects use `--shadow-on-night`; a top light edge (`--light-edge`) keeps their outline.
- **Sheens** (`--material-*`) are white fading out from the top. They only lighten a tint, so dark text on it gains contrast.
- **Pattern** (`--pattern-night`, `--pattern-ink`): the stepped square of the school's own pattern (`public/brand/patrones`) as a faint tone, always faded towards the lower left, where the words are. Night panels, stage thresholds, the first job, the shutters. Never on paper or on the ground.
- **Lists** of records sit together in one paper panel with a line between rows (attendance, conversations, the day's timetable), never as loose lines on the ground.
- Stage colour says who is being talked about. It is never decoration, never a status colour.
- Body text on red fails contrast. On red use text of 24 px or larger, or use the tint with `--night` text.
- Jade also means "passes / done" in staff tools (check squares, approved banner). Red-deep means "needs review".
- Verified contrast pairs: night on ground, night on paper, ground on night, muted on ground (about 5.6:1), night on jade, night on yellow, night on any tint.

### Type

Three families, three jobs. This is the typographic signature of the product.

| Voice | Family | Weights | Used for |
|---|---|---|---|
| The human voice | Cormorant Garamond | 500, 600; roman and italic | Names, what the tutor observed, what the child said, the dinner question, page headlines |
| The interface | Hanken Grotesk | 400, 500, 600 | Buttons, explanations, navigation, body text |
| The record | Uncut Sans (the interface face) | 500 | Dates, sources, labels, statuses. 12 px, sentence case (`type-record`). No monospace anywhere, no uppercase (owner, 24 Dec 2026) |

- Roman serif = something asserted ("Explicó el gráfico…"). Italic serif = something said or asked («¿Qué descubriste?»).
- Serif never appears on buttons, inputs, table data or numbers in a data table. Large figures in a summary (for example "15") may be serif.
- The interface face is a setting: `src/app/typeface.ts` chooses Hanken Grotesk (the stand-in this guide shipped with) or Uncut Sans, the brand typeface (SIL OFL 1.1). Uncut Sans has no «º» or «ª»; the same file chooses where they come from: derived from Uncut's own «o» and «a» (`scripts/fonts/uncut.py`), or Hanken's pair from a two-character file. `tests/e2e/typeface.e2e.mjs` fails if either character is ever drawn by any other font.
- Scale (px): 11 · 12 · 14 · 16 · 20 · 24 · 30 · 38 · 48 · 60 · 76. Nothing in between.
- Headline settings: line-height 0.95–1.15, letter-spacing −0.01 to −0.03em. Body: 16 px, line-height 1.5.
- Maximum three weights per family on a screen.

Font loading:

```html
<link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,500;0,600;1,500;1,600&family=Hanken+Grotesk:wght@400;500;600;700&display=swap" rel="stylesheet">
```

In Next.js use `next/font/google` with `display: 'swap'` and expose the two families as CSS variables.

### Space and shape

- Spacing values: 4 · 8 · 12 · 16 · 24 · 32 · 48 · 64 · 96. No other values.
- Phone: 24 px side margin, 48 px between sections, 56 px top bar.
- Desktop: 48 px page padding, 48–64 px between sections, 32–48 px column gaps.
- Shape comes from four tokens in `design/tokens.css` («Shape»), never a literal: `--shape-panel` 28 px (panels, doors, thresholds, sheets, the dock, the rail; `rounded-panel`), `--shape-block` 18 px (blocks inside a panel: tiles, plates, inputs, notes, date blocks; `rounded-block`), `--shape-pill` (controls: buttons, chips, switches, state pills, nav items; `rounded-pill`) and `--shape-mark` 2 px (the record's marks: knots, state squares, shares, bars; `rounded-mark`). Circles only for the record button, initials and the ring's bubbles. Setting panel, block and pill back to 2px restores the earlier square look in one place.
- Display sizes 96 and 128 exist for one thing per screen (the greeting's name, a giant day numeral).
- Touch targets at least 44 px high. Primary action 56 px. Secondary 48 px.
- Lines: 1 px `--line`, only as dividers above a row. Never a full box.

### Wordmark

«Familias Paradise» is the product's name set as a logo. It replaces the typed «Paradise» in every top bar. The sign-in pages show it in the bar and the school's imagotype on their panel (`LogoPanel`); `/e/[token]` and the 404 keep the imagotype (DESIGN_DECISIONS 15).

- **Typeface: Montserrat, as in the logotype.** The logotype inside the official imagotype is Montserrat: Bold for «Paradise», Regular for «International College». We checked this by laying Montserrat's outlines over the imagotype's paths: they match letter for letter, and the x-height is 0.769 of the cap height, as in Montserrat Bold (Uncut Sans is 0.714). The wordmark uses the same faces with the same spacing. «Familias» is Regular, untracked, like «International». «Paradise» is Bold, tracked +7/1000 em, the value fitted to the imagotype's own letters. The font files and their licence are in `scripts/brand/fonts/` (SIL OFL 1.1, no Reserved Font Name, from github.com/JulietaUla/Montserrat). The OFL allows a font in a logo, and outlines in an SVG are artwork, not the font. Only the generator reads these files. Montserrat is never loaded as a web font, and the interface stays Uncut Sans.
- **Files** (`public/brand/familias/`, text in outlines, tight `viewBox`, `<title>`): `familias-apilado-*` (stacked, the top bar's form), `familias-horizontal-*` (one line), `familias-con-imagotipo-*` (the official imagotype, a hairline, then the stacked wordmark) and `familias-icono-*` (app icon). Each comes as `-crema` (night `#28282B` ink for ground and paper) and `-noche` (`--on-night` `#F1ECE0` ink for night). The exception is `familias-con-imagotipo-noche`: it is white `#FFFFFF`, see below. All of them come from `scripts/brand/wordmark.py`; the PNG icons come from `scripts/brand/icons.mjs`. Never edit a file by hand.
- **In code.** `<Wordmark />` (stacked, `src/components/ui/Wordmark.tsx`) and `<WordmarkLine />` (one line, its own module so pages that draw only the bar ship one form) draw the outlines inline in `currentColor`, so they are night on ground and paper and cream on night with no second file. Its accessible name is «Familias Paradise». The top bar shows it stacked at 28 px and links it home as «Familias Paradise · Inicio». The team's portal has its own mark, see «Staff Paradise» below.
- **«Staff Paradise».** The school's team works in the same product under its own name: «Staff» Regular over «Paradise» Bold, from the same generator (`public/brand/staff/`, the same eight files; `public/staff-icon*`). `<StaffMark team />` sets a hairline and the person's team beside it, in the interface face: Docentes (teachers and tutors), Coordinación, Bienestar (psychology), Dirección (leadership), Administración (the office). The team comes from the role (`STAFF_TEAM`, `src/lib/brand.ts`), not from the area being visited, so a coordinator reads «Coordinación» everywhere. Staff tabs, the installed app (`/staff.webmanifest`), the team's door, «Cuenta» and the staff notices say «Staff Paradise». `/entrar` carries neither mark. Text about what a family receives keeps «Familias Paradise».
- **Clear space.** Leave one cap height of the «P» in «Paradise» free on every side (12 px at the bar's 28 px). Next to the imagotype, the same space falls on each side of the hairline.
- **Minimum size.** Stacked 22 px high (6 mm in print). Horizontal 11 px high (3 mm). With the imagotype, 48 px high (13 mm). App icon text reads from 32 px; below that the icon is a dark square only. We rendered the wordmark at 1× on ground and on night. Stacked, it is muddy at 14 px («ili» closes up), readable at 16–18 px with a thin, grey «Familias», and clean at 20 px. Horizontal, it is muddy at 7 px, thin at 8 px, readable at 9 px and clean at 10 px. Each minimum is one step above clean. Montserrat Regular is lighter than the Uncut Medium tried first, so these are one step above that set's 20 and 10 px. The millimetres are the pixel minimums at 96 px per inch, rounded up.
- **With the imagotype.** Use `familias-con-imagotipo-*` as it is. The imagotype is the official file, unchanged in both paths and colour: night `paradise-imagotipo.svg` on cream, white `paradise-imagotipo-blanco.svg` on night. On night the wordmark and hairline beside it are white too, because cream next to the mark's white reads as a second colour. «Familias» starts at the cap height of the imagotype's «Paradise», and the wordmark's «Paradise» sits on the baseline of «International».
- **Don't.** Retype it in live text or another face. Stretch it, outline it, or change the weights or tracking. Give it a shadow, a gradient or a box. Colour it in anything but night or `--on-night` (never a stage colour), except white inside the night lockup. Recolour the imagotype. Put it on a photo or on the red stage accent. Set it closer than the clear space to other text, except the team's name in the staff bar. Make a new lockup with the imagotype, or crop the emblem out of it.

---

## 3. Components

All of these exist in the reference screens. Build each once as a component and reuse it.

### Eyebrow
A quiet label in the interface face, 14 px, weight 600, muted. Opens every section.

```html
<div class="eyebrow">El momento</div>
```
```css
.eyebrow{font:600 14px/1.4 var(--font-ui);color:var(--muted)}
.eyebrow::before{content:"";width:20px;height:1px;background:currentColor}
```

### The shuttered photo (hero) — the signature element
A visual signature only: no copy calls the product a «ventana» or explains the shutters. A 400 px-high block (phone) in the stage tint holding the photo, with a cream mullion cross (2 px vertical and horizontal lines through the centre) and two night-coloured shutters that slide apart on load. See section 4 for motion. If there is no photo, the hero is omitted and the screen opens with type (see the Secondary and hard-week variants). Never show a stock or placeholder image.

### Name block
Eyebrow "Momento de la semana", then the child's first name in serif 600 at 76 px (line-height 0.95, −0.03em), then a stage tag: the school's stage mark (a square with its lower-right quarter stepped, `public/brand/etapas/marca-*.svg`) at 10 px in the stage accent, followed by record 12 px "4.º B · Global Primary". The stepped mark says which child; plain squares stay the pass/fail marks of staff tools.

### Moment
Serif 600, 30 px, line-height 1.15. One or two sentences. Followed by a signature row: divider, tutor name in sans 14/500 on the left, date as a record on the right.

### Child's words
A paper-coloured block (24 px padding) with eyebrow "En sus palabras" and the quote in serif italic 24–30 px, in «comillas». Record caption: who and consent ("Valentina, 9 años · ella eligió compartirlo"). In Early Years the block is jade, the quote is 38 px, and there is a play button for the recording.

### Data row
Divider on top, small record label, then one sans sentence. Used for "Lo que hay detrás": the learning, the Mapa Personal goal, the value.

### Night block
Full-bleed `--night` with 48 px vertical padding. Eyebrow in `--on-night-muted`, the question in serif italic 38 px, one line of guidance in sans. One per screen. It is where reading ends and the conversation at home begins.

### Buttons
- Primary: night background, cream text, sans 600 16 px, 56 px high, full width on phone, pill shape (`--shape-pill`).
- Secondary: paper with the control shadow, sans 500 15 px, 48 px high, pill shape.
- Text link: underlined, sans 500 15 px. Hover goes to the stage deep colour.
- Chip (filter / pick a student): 44 px high, paper with the control shadow, pill shape; selected = night. A set of chips that switches one view is a segmented switch (§15, component 10).

### Staff components
- Check square: 12 px. Filled jade = passes, 2 px red-deep outline = fails, empty = not applicable.
- Status as a record: "Lista" (jade deep), "Por revisar" (red deep), "La escribe usted" (night).
- Flag block: `--alert-bg`, bold statement of the problem, one sentence of help, one action.
- Big figure: serif 600, 60 px, with a record label under it.
- List row (desktop): grid row with a top divider, 16 px vertical padding; hover and selected use paper.

### Picture slots
Photos are real or absent. A slot is a block in the stage tint with a record caption at the bottom left. Drawings use `object-fit: contain` on paper; photos use `cover`.

School photos (`SchoolPhoto`, registered in `src/content/photos.ts`) are the school website's own authorised photos, used as context only: a place, an activity, a stage. Never a named student's portrait or avatar, never the Momento's photo of a child, never on a Momento or the hard week. Each carries the record caption «Foto del colegio · …» under it (never text on the photo), a fixed ratio, and lazy loading. One per screen at most; next to a child's name only a group or a place. Never on a sign-in page (owner, 24 Dec 2026). Today: the hilo header from 600 px (`stagePhoto`), the Paradise Ascend pages (`/ascend/[studentId]`: the website's Ascend photo, cropped clear of its overlay; `/estudiante/ascend`: a university laboratory, captioned with where it was taken), and `/dev`.

---

## 4. Motion

One animation: the shutters open over the photo. Nothing else moves except state changes.

```css
@keyframes openL{to{transform:translateX(-101%)}}
@keyframes openR{to{transform:translateX(101%)}}
@keyframes rise{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}
.shutter-l{animation:openL 1s cubic-bezier(.5,0,.15,1) .3s both}
.shutter-r{animation:openR 1s cubic-bezier(.5,0,.15,1) .3s both}
.rise{animation:rise .6s cubic-bezier(.2,0,0,1) both} /* delays .85s, .91s, .97s */
@media (prefers-reduced-motion:reduce){.shutter-l,.shutter-r,.rise{animation-duration:.01ms;animation-delay:0s}}
```

- Only `transform` and `opacity`. No layout properties, no scroll-jacking, no parallax, no looping decoration.
- Only the child's newest Momento opens its shutters, once per browser session. Older Momentos in the thread are an archive: they render open. On a return visit in the same session the newest is already open too.
- The shutters wait for the photo to decode, at most 600 ms, so they never open onto an empty tint. The name block waits with them.
- State changes (hover, pressed, selected, step change): 150 ms ease-out.
- The only loop allowed is the recording waveform while the microphone is live.
- With reduced motion the shutters are simply open.

---

## 5. Screen anatomy

### A weekly Momento (family, phone-first)
1. Top bar: the «Familias Paradise» wordmark left (§2, Wordmark), week as a record right ("Sem 12 · 17–21 may").
2. The shuttered photo or a type-led hero.
3. Name block.
4. El momento, signed and dated.
5. En sus palabras.
6. Lo que hay detrás: learning, Mapa Personal, value. Three rows at most.
7. Night block: the dinner question.
8. One primary action ("Responder con mi voz"), one quiet link ("Ver los 11 Momentos de este año").
9. Footer as a record: when the next one arrives; who can see this page.

### Variants by stage
| | Early Years | Global Primary | Global Secondary |
|---|---|---|---|
| Colour | jade | red | yellow |
| Who writes | The teacher assembles it | The tutor writes, the child adds a sentence | The student writes, the tutor adds one line |
| Hero | Shuttered photo | Shuttered photo | Type-led: "Esta semana lo escribe él" |
| Child's voice | Recorded audio and a drawing | A quote | The whole text |
| Home prompt | A task that belongs to the child | A dinner question | "Una pregunta, no un interrogatorio" |

### The hard week
No photo, no stage colour, no automatic draft. Headline in serif 60 px ("Esta semana le costó."). What happened, what the school did, what the tutor proposes, the link to the child's own goal. Primary action is a conversation with a person ("Hablar con su tutora esta semana"). It is written by the tutor, word for word.

### Staff screens
Teachers capture on the phone in a night room (used in a classroom, one hand, glanceable; §14 «Capture: a room with a door»). Review and leadership screens are desktop on ground. Staff screens use the same type and tokens; they earn density with rows, never with cards.

---

## 6. Words

Voice: a professional educator who knows the child. Warm, exact, calm. No hype, no exclamation marks, no emoji, no school jargon.

- Address families as "usted". The school is "nosotros" only when a person signs.
- Names: the child's first name. Staff as "Prof. Lucía M., su tutora" / "Miss Carla V., su maestra".
- Dates: "Vie 21 may", "4:00 p. m.". Week: "Sem 12 · 17–21 may".
- Quotes use «comillas latinas».
- Buttons say what happens: "Responder con mi voz", "Aprobar los 15 que pasan", "Hablar con su tutora esta semana".
- Programme names exactly: Early Years, Global Primary, Global Secondary, Currículo Internacional Paradise, Programa de Desarrollo Personal Paradise, Mapa Personal ("Mi camino" in Early Years), Paradise Ascend, Ruta de familias.

Writing a moment (this is also the quality bar the drafting model is held to):

| Weak | Strong |
|---|---|
| «Valentina trabajó muy bien esta semana.» | «El miércoles explicó a toda la clase el gráfico de las plumas, sin leer sus apuntes.» |
| «Participó activamente.» | «Hizo tres preguntas sobre la escala del gráfico.» |
| «¿Te gustó el proyecto?» | «¿Qué descubriste al medir las plumas?» |

Rules for content about a child:

1. One Momento, one moment. Not a summary of the week.
2. A fact someone could have seen: what, when, with what.
3. No adjective without a fact.
4. Never name another student.
5. The dinner question is open and only the child can answer it.
6. Every statement shows its source and date.
7. If the school has no data, say so and pass it to a person. Never guess.
8. Hard news is written by a person and ends in a conversation with a person.
9. Nothing reaches a family without the tutor's approval.
10. No religion in any text. Values are presented as universal principles.

Content limits: moment up to 220 characters; child's words up to 160; each "detrás" row up to 120; question up to 80.

### El nombre

**Decision (11 Dec 2026, owner's brief).** The weekly piece a family receives is the **«Momento de la semana»**. It was «Ventana de la semana»; families did not read «ventana» as a weekly story about their child. «Momento» names what is inside: one real moment, seen by a person, with a date.

Capitalisation and agreement:

- «Momento de la semana» is the name: capital M, «de la semana» lowercase.
- **«Momento»** with a capital M when it means that weekly piece: «el Momento de Valentina», «Ver el Momento», «once Momentos», «Próximo Momento», «Semana sin Momento».
- **«momento»** in lowercase for what happened in class and what a teacher records: «registró un momento», «Sin momento», «Guardar el momento», and ordinary Spanish («en este momento»).
- It is masculine: «el Momento… listo, abierto, aprobado, entregado; lo escribe usted; véalo». Check pronouns sentence by sentence, never by search and replace.
- Buttons say «Ver el Momento» / «Ver los Momentos». «Abrir» is kept only for opening a message or link (staff counts: «Momentos abiertos antes del lunes»).
- No metaphor about the old name: nothing «se abre» or has «persianas» in copy. The shutters stay as a visual signature only.
- Identifiers keep the old word on purpose: URLs (`/ventana/…`, `/estudiante/ventanas`), route folders, tables and columns (`windows`), template names (`ventana_semana`), change kinds (`ventana_*`), test ids.

Two names considered and not used:

1. **«La semana de [nombre]»**: personal and plain, but it promises a summary of the week, which rule 1 above forbids.
2. **«El viernes de [nombre]»**: names the ritual of the Friday 4:00 p. m. arrival, but breaks on holiday weeks and says nothing about what is inside.

### Espacios, never «herramientas»

A family never reads «herramientas». Each part of the family layer is named by what it gives: **Bienestar, Aprendizajes, Mapa Personal, Futuro, Comunicación, Resumen del bimestre, Ruta de familias, Comunidad** (and the «Momento de la semana»). When a collective word is needed it is **«espacios»** («los espacios de Valentina»). Staff and developer screens may say «herramientas» only for software tools, never for these spaces.


### Espacios y paneles

In a child's world (`/espacios/[id]`, §13), under this week's Momento, the eight espacios of that child stand as **panels**: blocks with height and width, never a list of hairline rows. The same eight panels are the way into eight pages. Inicio no longer lists them: it opens one stage door per child (§13). Built with `WorldSpacePanel` (inside a world) and `SpacePanel` (the host version, kept for the gallery), one loader per space in `src/lib/family/spaces/` (each reads through `withActor`, so row-level security decides), all of them in `/dev/galeria/espacios`.

**Anatomy, top to bottom.** In a world each panel is a `<section data-space>` whose name is the link (`.fp-panel-link`, ≥ 44 px; its target covers the panel); the stage icon of the space leads it (48 px in Early Years, 32 px on a red tile in Global Primary, 24 px in Global Secondary).

| Part | Voice | Size |
|---|---|---|
| The space's name | Interface, 600 | 20 px |
| The state: a 12 px mark and its words | Record | 12 px |
| One lead figure, decorative (`aria-hidden`) | Hand-built marks (`SpaceFigure`) | 64 px tall; 96 px from 1024 |
| One live sentence about this child | Voice, 500 | 24 px; 30 px from 1024 |
| Where the sentence comes from, and when | Record | 12 px |

**Surfaces.** Paper, night or the child's stage tint, in a three-step rhythm (stage · paper · night: Bienestar, Aprendizajes, Mapa Personal, Futuro, Comunicación, Resumen del bimestre, Ruta de familias, Comunidad), so no two panels that touch share a surface, in one column or in two. No shadow, no border, no gradient; panel shape (`--shape-panel`); 8 px between panels (12 px from 1024). The stage tint carries night text only: muted is under 4.5:1 on a tint. The stage colour itself appears only as a background (a knot's fill, the bimester in course, this month).

**Grid.** One column on a phone (each panel full width, at least 160 px tall). From 600 px each world lays them out its own way (`.fp-spaces-grid`): Early Years in two columns with the first and last panel across the row (few, large, with air); Global Primary in two, then three columns from 1024 px like a work board; Global Secondary in two, then four columns like a notebook. There is no child switch on Inicio any more: each child has a door. `/?hijo=<id>` (old links) redirects to that child's world.

**States.** Told by a shape and a word, never by colour alone:

| Kind | Mark | Words, for example |
|---|---|---|
| `nuevo` | Filled square | «Nuevo desde el lunes» |
| `pendiente` | Outlined square, 2 px | «Pendiente de su respuesta» (only for something the family owes) |
| `por_venir` | Dotted square | «Por venir en junio», «Llega en Global Secondary» |
| `en_curso` | Half-filled square | «Semana 3 de 10», «Respuesta enviada», «Un día sin registro» |
| `al_dia` | Short rule | «Al día», «Registro al día» (Bienestar: the record, never the child), «Lo decide Valentina» |
| `sin_registros` | Dashed rule, softer ink | «Todavía sin registros», «No disponible ahora» |

**The live-sentence rule.** Every panel says one thing about this child, written from rows read as the guardian, with the date and the source of those rows under it («Asistió dieciocho días de mayo, sin faltas.» · «Registro de asistencia · Mié 26 may»). No sentence is invented, averaged or predicted; a count is said in words; when there is nothing yet the sentence says so plainly («Valentina todavía no comparte metas con ustedes.»). A source that rests on example data says so in the same line («Bimestres de ejemplo», «Fecha de ejemplo», «Práctica de ejemplo»). A loader that fails gives its panel «No disponible ahora» and the panel stays a way in.

**Pages.** A space of one child (Bienestar, Aprendizajes, Mapa Personal, Futuro or Paradise Ascend, Resumen del bimestre, and the hilo) lives inside the child's world: a band with «Los espacios de [nombre]» and the stage logo, the intro in the world's field (the space's icon, eyebrow, the one h1 in the world's voice, the records), then the body in the world itself (`WorldBody`): the world's ground carries through, each section a heading in the world's voice with its stage icon (on the jade field in Early Years, on a red-tint module in Global Primary, in light on night in Global Secondary) beside a small sheet that holds its figure or long text (`WorldSection`, `WorldBlock`: paper, or the host's ground as a module on Global Primary's paper board, in the host's ink so every figure reads AA). The rhythm is the world's (`--world-body-gap`): Early Years few large things far apart, Global Primary modules 8 px apart with a short red lead, Global Secondary sheets under a yellow hairline with the night showing between. Nothing in the host's own colours sits directly on the world's ground: it goes on a sheet, or in a `HostIsland`. At the foot, the spaces are the world's tiles (`SpacesNav world`, each with its stage icon, the current one inverted). The spaces of the whole family (Comunicación, Ruta de familias, Comunidad) and the family calendar stay on the host: «Inicio» one tap away, the switch between children under the title, the spaces nav at the foot. Pages refresh themselves where rows can change (`LiveRefresh`). Loading skeletons are drawn inside the world (`WorldSpaceSkeleton`, `WorldPanelsSkeleton`) because the world is the segment's layout.

**Do**

- One figure per panel, from the same family of marks as the hilo, the attendance month and the date block.
- One sentence, about this child, from records; its source and date as a record.
- Name a space by what it gives; «espacios» when a collective word is needed.

**Don't**

- No hairline-row list of the spaces, no cards with borders. Icons only from the stage kit (§13), never a grid of icons on their own.
- No private goal of the Mapa Personal anywhere on a family surface: not drawn, not counted, not dashed. The dashed line is the student's own map.
- No health data, diagnoses or scores in Bienestar; no invented dates, programmes or figures in Ruta de familias or Comunidad.
- Never «herramientas».

---

## 7. Accessibility and responsiveness

- WCAG 2.1 AA. Real `<button>`, `<a>`, `<label>`; visible focus ring (2 px night, 2 px offset); `aria-pressed` on toggles; `aria-live="polite"` on recording state.
- Every audio item has a transcript. Every photo has alt text written from the moment.
- Text can scale to 200% without loss; do not fix heights on text containers.
- Family screens are designed at 390 px and must hold from 320 px. On desktop the Momento becomes a centred 560 px column; do not stretch it into a dashboard.
- Many families open the link on mid-range Android phones on mobile data: page weight under 300 KB before the photo, photo served as AVIF/WebP at device width, fonts subset to Latin.
- Icons are inline stroke SVG (2 px stroke, `currentColor`). No icon fonts, no emoji.

---

## 8. Extending the system to other modules

The wireframes for all modules are on page 1 of the design canvas (F01–F10, A01–A06, D01–D03, G01–G03, I01–I04). They are structure, not style. To bring any of them to the standard:

1. Decide who is speaking in each block and set the typeface accordingly.
2. Find the one thing the family should understand and make it the largest element, usually in serif.
3. Find the one action. Demote everything else to a link or remove it.
4. Inside a page, use rows, not cards; replace borders with spacing and surface contrast. The one exception is a family's espacios in a child's world: they are panels with real area (§6, «Espacios y paneles»), not hairline rows.
5. Put the source and date on every fact as a record.
6. Give the screen one inverted night block if, and only if, there is a natural hand-off to the family or to a person.
7. Use the child's stage colour once, as a field or a tag.
8. Write the copy to the rules in section 6 before styling anything.

Pattern map:

| Module | Lead element | Night block | Primary action |
|---|---|---|---|
| Inicio | This week's Momento, per child | The dinner question | See the Momento |
| Bienestar | One sentence on how the child is, signed by the tutor | When to talk to a person | Write to the tutor |
| Aprendizajes | What the child can now do, per area, as rows; the month's attendance in words, linking to Bienestar | What comes next | See the evidence |
| Mapa Personal | The child's four goals in their own words (serif italic) | The goal for this bimester | Respond to the goal |
| Futuro (Ascend) | Where the student is in Explora / Compara / Decide | The next decision and its date | Open the plan |
| Comunicación | The open thread and its 24 h promise | None | Reply |
| Resumen del bimestre | Three things that changed, with evidence | The conference date | Book the conference |
| Ruta de familias | This month's home practice | The practice itself | Mark as tried |
| Comunidad | The next event the family is part of | None | Confirm attendance |
| Asistente | The answer, with its source | "No tengo ese dato" hand-off | Ask / pass to tutor |

---

## 9. Review checklist

Before any screen is called done:

- [ ] Passes the five tests in section 1.
- [ ] Only token values; spacing on the scale; shape from the four shape tokens (panel, block, pill, mark), never a literal radius; shadow, sheen and pattern only through the depth tokens and utilities (§2), one level per object.
- [ ] A «vivo» figure (ring, meter, gauge, bubbles, bars) carries no score, percentage, rank or comparison of children; its count is said in words beside it (§15).
- [ ] Serif only for human voice and headlines; everything else in the interface face. No monospace, no uppercase labels.
- [ ] One stage colour; contrast checked.
- [ ] One primary action, 56 px, verb-first label.
- [ ] Every fact has a source and date; no other student is named.
- [ ] Works at 320 px and at 200% text; keyboard and screen reader pass.
- [ ] Motion limited to the shutters and 150 ms state changes; reduced motion respected.
- [ ] Empty, loading, error and "no data" states exist and are written in the same voice.
- [ ] Copy read aloud once by a Spanish speaker.

---

## 10. Brief to reuse with any model

Paste this, then name the module:

> You are designing a screen for Familias Paradise, the family layer of Paradise International College (Tacna, Peru). Read `docs/DESIGN_GUIDE.md` and open `design/reference/` first. Match the weekly Momento screen exactly in tokens, type roles (Cormorant Garamond for the human voice, Uncut Sans for the interface and the record), spacing scale, the shape tokens (28 px panels, 18 px blocks, pill controls, 2 px marks), surfaces by contrast, one stage colour and one primary action. Interface in Spanish with "usted". Start from the wireframe of the module, apply the eight steps in section 8, write the copy to section 6 before styling, and run the checklist in section 9. Use sample data only and label it as such. Deliver the phone layout first, then desktop, plus empty, loading, error and no-data states.

---

## 11. Notes for whoever builds from the design canvas files

The `.dc.html` files in `design/reference/source/` are design-canvas sources, not production code. They use inline styles and a small templating runtime (`{{ }}`, `sc-if`, `sc-for`). Take structure, values and copy from them; implement as React components with the tokens. `design/reference/static-html/` has the static screens as plain HTML that opens in any browser with the real fonts. The PNGs in `design/reference/screens/` were rendered with substitute fonts (Crimson Text, DM Sans) and are for layout only.

---

## 12. Figures

`docs/VISUAL_VISION.md` sets the direction («Un hilo, un telar, una tela») and wins where it
and this guide disagree about figures, motion or wide screens. This section is the working
reference for the pieces that implement it. The gallery at `/dev/galeria/figuras` (demo mode)
shows every one with fictional data in realistic states; open it before building a screen.

### The marks

The same mark means the same thing in every figure. Position and shape carry meaning; colour
only says whose stage it is.

| Mark | Drawn as | Means |
|---|---|---|
| Knot | 12 px square, radius 2, stage fill with a 1 px stage-deep edge | One delivered Momento |
| Open knot | Same size, 2 px night outline, figure background inside | A «semana difícil» Momento. Not a warning |
| Lane | 1 px `--line` hairline | One of the four questions (ser · oficio · carácter · contribución); a knot without a question sits on the centre line |
| Thread | 2 px night between knots with no school week missing | Weeks in a row |
| Gap | 1 px muted hairline | School weeks without a Momento, and the way to today |
| Feriado | A break in every line, record «Feriado» (vertical) | A week without a cycle |
| Por venir | 1 px muted dotted line | Weeks after today. Never knots |
| Hoy | 1 px night rule, record «Hoy» | Today's week |
| Casa | 8 px night house under (or beside) the knot, joined by a muted hairline | The family replied |
| State | 12 px square: dashed muted (sin momento), night outline (capturado), half night (borrador), full night (aprobado), 2 px red-deep box with a centre (por revisar) | Where this week's Momento stands (telar) |
| Share | 16 px square of `--line` that fills with night from the bottom, n of a whole | How much of a section received a Momento (tela). Neutral, never stage colour |

### Door figures

Each stage door draws one small figure from the same marks (`DoorFigure`, `src/components/stage`): the week as five days (present, absent, no classes, still to come, and a day of school with no record yet, drawn as a 6 px filled square so it never reads as an absence), the year's Momentos as modules, or Paradise Ascend's three steps (3.º–5.º, only with records). Each has its caption in words («Esta semana · vino 3 de 3 días», «11 Momentos este año»); the figure itself is decorative.

### Components (`src/components/viz`, data helpers in `src/lib/viz`)

| Component | Use |
|---|---|
| `Figure` | Every figure's frame: eyebrow (optionally a heading), optional serif lead, the one-line caption, then the figure, its legend, its source line, an optional hidden table |
| `YearThread` | The hilo. `size="full"` (lanes named, knots as links) or `"mini"` (Inicio, the whole strip one link). `orientation="auto"`: vertical rows under a 600 px container, horizontal above (CSS container query) |
| `Loom` | The telar (students × weeks: knots, this week's state, questions touched) and the tela (sections × weeks: share squares). A real table, row header pinned, weeks scroll in its own frame |
| `QuestionTally` | The four questions with a knot per Momento and the count in serif |
| `Tally` | Labelled counts as bars (kinds of «detrás» rows, areas) |
| `Steps` | A path: counts as a staircase (the week's pipeline) or states (Paradise Ascend) |
| `SmallMultiples` | Several weekly count series on one axis (Tendencia) |
| `Legend` | The marks and their names; presets `THREAD_LEGEND`, `TELAR_LEGEND`, `TELA_LEGEND`, `WEEKS_LEGEND` |

Build props on the server: `weekAxis(weekRows, today)` for the axis, `threadKnots(items, { href, replied })`
for knots, `tallyByQuestion(items)`, `tallyBy(items, key, label, keys)` for counts.

Layout for wide screens is in `src/components/ui/Layout.tsx`: `Page` (margins 24 · 32 · 48 px,
content to 1200 px, or `column` 560 px, or `full`), `Panes` (figure beside reading column;
sticky figure from 1024 px) and `Stack` (gaps on the scale). The tablet breakpoint is
`tablet:` (600 px); `lg:` is 1024 px.

### Do

- Caption every figure in one plain sentence that says what it counts; for a child, say it is
  not a grade («De qué han hablado sus once Momentos. No es una calificación.»).
- Give every figure a text equivalent: links with full names (YearThread, Loom), a list, or
  `Figure`'s hidden `table`.
- Keep a figure pane shorter than the screen when it is sticky; put the long list in the reading
  column.
- Show counts as numbers or words («15 de 18»). Use the serif only for one large summary.
- List in a legend only the marks the figure draws.

### Don't

- No scores, levels, percentages of progress for a child, averages to families, rankings or
  comparisons between students. No targets, trend arrows or forecasts the data model lacks.
- No stage colour as text, as status, or in leadership share squares. Never colour alone.
- No chart library, canvas or client JavaScript for a figure. No new animation: the thread
  draws once (≤ 900 ms, CSS, none with reduced motion) and state changes take 150 ms.
- No horizontal page scroll: only the hilo's and the loom's own frames scroll, and only when
  the weeks do not fit (16 px a week for the hilo, 20 px for the loom).
- No figure text under 11 px: labels are HTML, not scaled SVG text.

---

## 13. Etapas: tres mundos

**Decision (11 Dec 2026, owner's brief).** Early Years, Global Primary and Global Secondary are distinct programmes with distinct natures. Each is a **world** a person enters on purpose: a parent through a child's door, a teacher through a section. The app itself is the **host**: cream and night, calm, the same for everyone. A world never changes the host. The gallery at `/dev/galeria/etapas` (demo mode) shows the doors, the three worlds with family and staff samples, every icon in every stage, and the containment proof (`/dev/galeria/etapas/prueba`).

Code: `src/components/stage/` (`StageScope`, `StageDoor`/`StageDoors`, `WorldThreshold`, `StagePanel`, `StaffFrame`/`StaffRow`, `StageLogo`, `StageIcon`); the written identities in `identity.ts`; all world CSS in `stage-worlds.css`, imported once by `StageScope`.

### The three identities

Each world follows from what the stage is. They differ in surface, shape, rhythm, type and motion, not only in colour; they stay one family because they share the tokens, the three voices, the shape tokens, the stepped corner of the stage mark and one icon grid.

| | Early Years · «Jugar y descubrir» (3–5) | Global Primary · «Hacer y leer» (6–11) | Global Secondary · «Escribir y decidir» (12–16) |
|---|---|---|---|
| What it is | Play, the senses, routines, Little Researchers. The child's voice is carried by the teacher (recorded, drawn). | Making, reading, projects. The tutor writes; the child adds their own sentence. | Authorship and decisions, Paradise Ascend. The student writes; the tutor adds one line. |
| Surface | A jade-tint field; full jade and paper masses. | Paper with red-tint modules; red only in blocks and marks. | Night, with light sheets where the student writes; yellow only as the threshold's line, icon tiles and marks. |
| Shape | The mark's step, large and filled (40 % × 48 px). | Modules that fit an 8 px gutter; the step is a missing module (33 % × 24 px). | The step traced with a 1 px yellow line, never cut (50 % × 16 px). |
| Rhythm | Few things, large, with air. Wide first panel; 24 px gaps; 192 px panels. | Pieces in rows of two and three, like a work board; 8 px gaps. | Columns and record, denser, like a notebook; four columns on desktop. |
| Type | The voice (serif) large: name 60 → 76 px, panel titles in serif 30. | Interface firm: panel titles in sans 20; the child's sentence in italic. | The record more present; the student's words in the serif. |
| Motion | Settles: fades in from 98 % scale, 420 ms, 60 ms apart. | Stacks: rises 8 px, 300 ms, 40 ms apart. | Traces: a hairline draws under the threshold (360 ms), then the text appears (240 ms). |
| Lead figure on its door | The week as five pebbles (attendance). | The year's Momentos as red-tile modules. | Paradise Ascend's three steps as a fine line (from 3.º, only when the data holds it). |

Motion plays once, on entering, with `transform` and `opacity` only, and not at all with `prefers-reduced-motion: reduce`. It is the third motion the product allows (after the shutters and the thread); nothing in a world loops or moves again.

### Colour and contrast

- Stage colours are **surfaces and marks, never text on white**. Text on a world is night, or cream on the Global Secondary night.
- On full jade, small text is night (jade-deep is 4.5:1 exactly there; no margin). On Global Primary red, text is 24 px and up only (night on red is 3.8:1); body text goes on the tint.
- The tests (`tests/stage/worlds.test.ts`) compute every text pair a world uses against AA.
- The official stage logos (`public/brand/etapas/*-logo.svg`) are shown as the school's files: never redrawn, recoloured or cropped, always on a plate where they read (paper for Early Years and Global Primary, night-soft for Global Secondary), never on their own stage colour. The stage's name is always written beside them, so they are decorative to a screen reader.
- Names exactly: Early Years · Global Primary · Global Secondary. Never plain «Primary».

### Icons: one hand, three inflections

`<StageIcon name stage size title?>` (`src/components/stage/icons/`). Twenty-seven icons, drawn in code on one 24-unit grid (live area 3–21) from the product's own marks: the knot (one Momento), the thread, the window cross, the casa (a family reply), the stepped corner. Each drawing is written once; the kit (`kit.tsx`) gives each stage its inflection:

| | Early Years | Global Primary | Global Secondary |
|---|---|---|---|
| Line | Heaviest (2.25 px at 20, 3.5 at 48), round caps and joins | 2 → 3 px, square caps, mitred joins | Finest (1.5 → 2 px), butt caps, mitred joins |
| Masses | Filled, soft corners; the knot is a pebble | Modules; the knot is the stage mark itself | Open; the knot is a small exact square |

- **Family set**: the eight spaces (Bienestar · spirit level at rest; Aprendizajes · steps; Mapa Personal · four goals, this bimester's filled; Futuro · a fork with both ways open; Comunicación · two voices overlapping; Resumen del bimestre · a milestone over four bimesters; Ruta de familias · from the casa, a path still to walk; Comunidad · families in a round), then Momento (the window cross), Hilo, Calendario (the date block), Asistencia (five days), Evidencia (a piece of work hung from its pin), Aviso, Respuesta (casa joined to its knot).
- **Teacher set**: Captura (viewfinder and the record circle), Borrador (the window half filled, as in the telar), Controles (three checks, two pass), Revisión y aprobación (the window approved), Respuestas de familias (casas side by side), El telar (the loom: beams, warps and wefts woven over and under), Mi sección (the room and its places), Estudiante, Resultado del bimestre (four bimesters with body), Paradise Ascend (three stations on one rising path), Dirección · la tela (share squares), Envío del viernes (the Momento leaves for home).
- Never the usual school-portal set: no mortarboard, book and apple, bell or speech bubble.
- Paint is `currentColor` only, never a stage colour. Knock-outs are even-odd geometry, never SVG masks or ids (a server-rendered icon can be sent twice with one id).
- Decorative by default (`aria-hidden`); pass `title` only when the icon stands alone, and it becomes `role="img"` with that name. Drawn for 20 px and 48 px; do not go below 20.
- Size per world: 48 in an Early Years panel, 32 on a red tile in Global Primary, 24 in Global Secondary, 20 in rows, eyebrows and staff headers.

### Scope rules (containment)

- **`StageScope` sets a world on one DOM subtree, nothing else.** It renders one element with `data-stage` (the stage tokens), `data-stage-world` and `data-world-variant`, and the world's custom properties come from `stage-worlds.css` rules rooted at that attribute. No class or attribute on `<html>` or `<body>`, no variable written at runtime, no `:root` rule, no scroll lock, no layer, no portal. Unmount it and nothing is left.
- Every rule in `stage-worlds.css` starts with `[data-stage-world`; the only exceptions are the `::view-transition-*` pseudo-elements of the door, which exist only while a transition runs. A unit test parses the file and fails on any other selector.
- **Host chrome inside a world stays host-styled**: wrap it in `HostIsland` (`data-host`), which takes back the host's ground, ink and focus ring. The top bar and its wordmark, the demo bar and the account link are host chrome. Put the top bar outside the scope when you can; use an island when you cannot.
- Proof: `tests/stage/scope-mount.test.ts` mounts and unmounts every stage and variant beside a host in a real browser engine and requires the host's computed styles, tokens, attributes and scroll to be identical before, during and after; `tests/e2e/stage-worlds.e2e.mjs` walks gallery host → each door → the child's world → back and compares host screenshots pixel for pixel, and does the same with Rosa's real Inicio after a world was opened.

### In the family area (what is built)

- **Inicio is the doors.** A greeting and one line that says what is new («Llegaron 2 de 3 Momentos…»), then one `StageDoor` per child, eldest first (`[data-doors]`): one child gets one wide door; two children two doors side by side from 768 px; three children a row of two and one across; two children in one stage get two doors of the same world, each with its own name and line. Each door carries the child's live line (today's late arrival or absence first, the day it happens; else the newest evidence or Paradise Ascend record; else the newest attendance; read as the guardian through `withActor` in `src/lib/family/doors.ts`, with its date and source as a record), this week's Momento in words (and «Ver el Momento de [nombre]» when there is one), and the stage's lead figure. Under the doors stay host: pending links, «Para la cena» (the week's questions, night block), the next Momento's date with «Ver el calendario de la familia», the school's activities by stage, and the footer. Inicio has no child switch.
- **Each child's world** is `/espacios/[id]`: the route's layout (`WorldLayout` → `ChildWorldShell`) guards the child, puts the host bar (wordmark to Inicio, year · section) outside the world, and opens one `StageScope variant="familia"` for everything below it. The world page shows the threshold (the door's other side: name, section, logo, «Volver a Inicio»), this week's Momento in the stage's own form (Early Years: a big jade panel with «En su voz» and «Para la casa»; Global Primary: a red module with «Su frase» and «Para la cena»; Global Secondary: a sheet with the student's own words in quotes, the tutor's line and the question under a yellow hairline), the eight spaces as that stage's panels, and the year (the hilo strip, the next Momento, the section's next dates).
- **Every page of one child** (Bienestar, Aprendizajes, Mapa Personal, Futuro, Paradise Ascend, Resumen del bimestre, the hilo) has the same layout with its place, so its skeleton is inside the world and the band leads back to the world. A page of one child never brings its own stage frame or second spaces nav (a unit test reads the routes: `tests/family/worlds-routes.test.ts`).
- **The student** (Global Secondary only) lives in the Global Secondary world: the host bar with «Estudiante», the night field with the five places as tiles with their icons (Esta semana, Mi hilo, Mi Mapa, Aprendizajes, Ascend), and each page on the reading sheet.
- **Print** (Resumen del bimestre, any space): the world's ground and field go white, the ink is night, and the host bar, the band, the step and the tiles do not print.
- **Proof** (law 2): besides the gallery walk, `tests/e2e/stage-worlds.e2e.mjs` walks Rosa's real Inicio → each door → the child's world → a space → back to the world → Inicio by the wordmark, on a phone and a desktop, checks that nothing was set on `<html>`, `<body>` or `:root` at each stop, and compares Inicio's screenshots pixel for pixel; it also prints Resumen in each world. `tests/e2e/accessibility.e2e.mjs` runs axe (WCAG 2.1 AA), the 44 px targets and the 320 px reflow on every page of one child in each of the three worlds, and checks that entering a world has no motion with reduced motion.

### Variants

- **`familia`** (immersive): a child's world, the whole content area below the host bar. The world page opens with `WorldThreshold` (the world's field, the child's name in the world's voice, the logo on its plate, the world's line and an always-visible «Volver a Inicio»); a space opens with the band and `WorldIntro`. Panels are `WorldSpacePanel` (the gallery's `StagePanel` is the same idea with sample data). Section headings inside a world are `WorldHeading` (the stage icon on its plate, the world's voice), a page's body is `WorldBody` with `WorldSection` and `WorldBlock`; the main action is `.fp-action` (the world inverted: its ground on its ink; paper on night on a sheet and in Global Primary).
- **`puerta`**: the door itself (`StageDoor`), a panel on the host that previews the world. `StageDoors` lays out one, two or three children: full-width blocks of at least 160 px on a phone, a 2-column grid from 768 px, an odd last door across the whole row. Two children in one stage get two doors of the same world, each with its own name and line.
- **`personal`** (staff): denser and work-first. The stage is a calm frame around the section a teacher works in (`StaffFrame`: an 8 px band of the stage colour, a header plate in the world's field with the section, the logo and the week's counts, the stepped corner), and the work stays on the host's ground in rows (`StaffRow`). Panel titles return to the interface face; gaps 8 px; the name 30 px. A teacher with sections in two stages changes world by section: one scope per section, never one per page.

### The door (law 3: a door, not a switch)

The child's name on the door is the link and the whole door is its target. The door and the world's threshold share a view-transition name, so on entering the door morphs into the threshold (420 ms) while the world slides in 32 px from the side the step faces; leaving reverses it, faster (300 ms). Links carry the transition types `etapa-entrar` / `etapa-salir` (`ENTER_WORLD` / `LEAVE_WORLD`). It uses React's `<ViewTransition>` as Next 16 ships it, with no configuration: without browser support the page simply changes, with reduced motion nothing moves, and browser Back does not animate. Only one door per child may carry the morph name on a page.

### Do

- Enter a world only from a door or a section: a deliberate act with an obvious way back.
- Keep one world per child and one per section. A page that shows two children shows two doors, not two worlds.
- Let the world be more expressive than the host (law 4): denser in Global Secondary, larger in Early Years.
- Keep every fact in a world dated and sourced, as everywhere else.

### Don't

- Don't put `data-stage-world` on `<html>`, `<body>`, a layout root or a shell. Don't toggle a class on the document. Don't write a world's variable from JavaScript.
- Don't style host chrome from a world, and don't select `header`, `nav`, `body` or `:root` in `stage-worlds.css`.
- Don't use a stage colour as text, as a status, or on the official logo.
- Don't make three colourways of one layout: if a new screen looks the same in the three worlds except for colour, it is not finished.
- Don't redraw a stage logo, draw a new icon outside the grid and kit, or add an icon from a library.

## 14. Portal docente

The teacher portal is where the school's work becomes what a family receives. It uses the same worlds as the family side (§13), in the `personal` variant: the section's stage frames the work, the host stays the host. Code: `src/app/docente/*`, `src/components/docente/*`, `src/lib/review/week-home.ts` and `week-plan.ts`, `src/components/shell/StaffNav.tsx`.

### The home: «La semana» (`/docente`)

- One page, one question: what is the next job this week? The headline says it («Lo primero ahora: la asistencia de hoy.» or «Su semana está al día.»).
- The jobs, in the order the week happens: attendance, capture, drafts and the three checks, Friday's review and approval, replies, evidence and results, dates and notices, the telar; for a Global Secondary tutor also Paradise Ascend and the students who write. A teacher who is not the tutor gets no drafts or review; psychology gets the replies only.
- Each job is a panel (`JobPanel`, the «vivo» work card, §15 component 11) with real area: its stage icon and an arrow circle, its title, **one live line from real rows** («Faltan dos: Renata C., Fabián C. La captura cierra el viernes 28 de mayo, 3:00 p. m.»), a state in shape and words (the family panels' vocabulary: pendiente, en curso, al día, sin registros, por venir), a segmented meter when the job counts people («16 de 18 con momento», whole counts from `planWeek`), the state as a pill, the initials of who is still missing (capture only), and the meeting line. The whole panel is the link.
- Beside the headline, from 1024 px, the week rail (§15 component 4): Monday to Friday, today in night, the week's capture close and send with their times, the next notice of the section, and the now line.
- The most urgent job comes first, by day and hour (`planWeek`, pure; it reads the demo clock). A school morning starts with attendance; the afternoon before the close, the missing moments; once capture closes on Friday, the review; an overdue reply jumps ahead of everything but the morning's attendance. Ties keep the week's order. The first panel is the lead: full jade (Early Years), red tint with a red icon tile (Global Primary), night (Global Secondary).
- Grid: one column on a phone; two from 768 px with the lead across; Global Primary three columns from 1024 px (lead spans two), Global Secondary four (lead spans 2×2). Early Years stays two: larger, calmer.
- No boxed borders; depth from the tokens (§2); shape tokens only (panels 28 px, pills for states); tokens only. Entry motion per stage (settle, stack, appear) only under `prefers-reduced-motion: no-preference`.

### The frame: the section's stage

- Every screen that works on one section puts that work inside `SectionFrame` (a `StaffFrame`, one `StageScope variant="personal"`): the 8 px band, the header field with the section, the small stage logo on its plate, the role («Su tutoría», «Por delegación esta semana», «Usted enseña aquí»), the week's counts with the stage's icons, the stepped corner, and a 2 px foot band. The work inside stays on the host's ground.
- The page's own head (`StaffPageHead`) stays host: a 24 px icon in the **host inflection**, the record eyebrow, the serif h1, a muted lead, the meeting line, then the section switch.
- **Section switch** (`SectionSwitch`, `nav "Secciones"`): one entry per section, each with its stage mark, name and the stage and role as a record. The current one is night. A teacher with sections in two stages (Prof. Andrés T.: 4.º B Global Primary and 3.º A Global Secondary) changes frame by section; the page around it does not change.
- Screens: La semana, Asistencia, Captura (a room, below), Revisión del viernes, Respuestas (framed for a tutor of one section), Aprendizajes, Avisos, Mi sección (the telar), the year of one student, Paradise Ascend and Estudiantes que escriben (Global Secondary). Dirección and the office keep the host and the same head system with their own host icons («la tela» for Dirección); their «n de N» figures do not change.
- The review's preview («Así lo recibe la familia») is the family's own world: `StageScope variant="familia"` around the article, the top bar a `HostIsland`, the Momento on the world's light sheet so the library components keep their AA ink. A hard week stays neutral, as the family receives it.

### Capture: a room with a door

Capture is night, phone first, one hand. It is a contained mode, never a page-wide skin: one night room (`data-capture-room`) under the host bar and the navigation, which never change colour. The live demo's «Recién actualizado» line sits above the room on the host's ground, in the host's ink (AA), never inside the night. On a phone the room runs edge to edge between them; from 600 px it is a 640 px column on the host ground. Its threshold carries the section and the day, and «Salir de la captura» leads back to the week. The door in is the home's capture panel or the navigation.

### Navigation

- **Phone (under 600 px)**: a one-handed dock (§15 component 8): a night panel floating 12 px above the foot, five cells: La semana, Asistencia, Captura, Revisión, then «Más». Captura, the centre, is a raised cream circle. «Más» opens the rest and «Cuenta» in a sheet above the dock (a native popover: no script to open it, Escape closes it, it closes on navigation). The current job is a night-soft cell with `aria-current`; «Más» carries it when the page is one of its own. The page keeps room for the dock at its foot.
- **From 600 px**: a row of pills under the bar with an icon and the full label (the current one night), wrapping onto a second line rather than scrolling sideways; «Cuenta» at the end. Areas with fewer than four items (leadership) get the row on a phone too.
- **From 1280 px**: a night side rail (§15 component 9), fixed at the left, the area's name at its head, the current job a cream pill, «Cuenta» at its foot. Same links and order as the row. Styles live in `src/components/shell/staff-nav.css`, imported by `StaffNav` only.
- Icons are the kit's **host inflection** (`stage="host"`): the Global Secondary construction with square caps, 1.75 px at 24, in currentColor. The stage inflections are for inside a frame only.

### Meeting points

Every teacher screen says, in one quiet line with the family's own icon, what the family sees as a result (`MeetLine`, `data-meet`). Only what the teacher may already read (RLS); never a family's private content.

| Teacher job | Family space | Line |
| --- | --- | --- |
| Attendance | Bienestar | «La familia lo ve en Bienestar» |
| Capture | Momento | «Se vuelve el Momento del viernes, solo con su aprobación» |
| Drafts and checks | Momento | «La familia no ve nada hasta que usted aprueba» |
| Approval | Momento | «La familia recibe el Momento el viernes a las 4:00 p. m.» |
| Replies | Comunicación | «La familia ve en Comunicación que usted la leyó» |
| Evidence and results | Aprendizajes | «La familia lo lee en Aprendizajes, con fecha y su nombre» |
| Notices and dates | Calendario | «Llega al Calendario de las familias de la sección» |
| Telar | Hilo | «Cada nudo es un Momento en el hilo de una familia» |
| Paradise Ascend | Futuro | «La familia lo ve en Futuro» |

### States

Loading: a neutral skeleton in the shape every docente screen now has (head, band, field, panels); it never guesses a stage. Error: inside the shell, so the navigation stays, with «Intentar de nuevo» and «Volver a la semana». Empty: each screen keeps its own empty state (no section, no week, a day without classes, a holiday week), on night inside the capture room.

### Do

- Start every teacher screen with the host head, then the section's frame, then the work.
- Write each panel's line from rows («Faltan 11 de 11 por aprobar»), in words when the number is small.
- Say where the family meets the job, with the family's icon.
- Keep every route one tap (bar) or two («Más») away on a phone.

### Don't

- Don't wrap the shell, the top bar or the navigation in a world, or colour them from a page (`html:has(...)` skins are gone; the bleed test in `tests/e2e/stage-worlds.e2e.mjs` compares the staff chrome pixel for pixel after a section's world).
- Don't use stage-inflected icons in host chrome, or host icons inside a frame.
- Don't rank sections, teachers or students, or score a week. Counts only, whole numbers.
- Don't show a family's words on the home; the replies screen is where the teacher reads them.

## 15. «Vivo»: the kit from the owner's five references

The owner's five references ask for an interface that feels alive: colour as the surface, one huge thing per screen, data drawn inside each card, soft shapes, night beside cream, time you can see. The kit takes that and leaves out what this product must not carry. Code: `src/components/vivo/*` (styles in `vivo.css`, imported only by the kit's components, so a route loads it only when a page on it uses the kit; the family layout and the Momento page never do). Gallery: `/dev/galeria/vivo`, in the three worlds.

**Not copied, ever:** a score or a health number in a ring, a percentage, a rank or a comparison of children, face photos as avatars (initials only), invented dates or figures.

| # | Reference piece | What it became | Where |
| --- | --- | --- | --- |
| 1 | Colour-block card with a figure | The worlds' panels and doors, now on the shape tokens; the teacher's work cards | §12–§14, `JobPanel` |
| 2 | Oversized greeting and a status line | `Greeting`: «Buenos días, / Rosa.» at 60 → 96 → 128 px, one status line from records with a night mark | Inicio |
| 3 | Giant day numerals with agenda | `BigDay`, `NextMomentoDay`: «Próximo Momento» as the day at 96/128 px in the interface face, the sentence and its source | Inicio, the child's world |
| 4 | Day rail with the selected day and a now line | `WeekRail` (`railEvent` builds its entries as instants) | `/docente`, `/calendario` |
| 5 | Stacked colour layers | The stage doors on a phone: three colour panels stacked with their stepped corners | Inicio |
| 6 | Segmented ring with an icon per segment | `SpaceRing`: the child's eight spaces clockwise, each segment's shape the space's state (filled nuevo, half en curso, calm al día, heavy outline pendiente, dotted por venir, dashed sin registros), the name in the centre, never a number. Each world inflects it (Early Years pebbles, Global Primary square modules, Global Secondary fine yellow on night) | The child's world |
| 7 | Message card: tinted ground, one action | `MessageCard`: each child's dinner question (or Early Years home task) on the child's stage tint, inside the night block, with one action: the Momento | Inicio («Para la cena», once a Momento arrives) |
| 8 | Dark dock with a centre action | The staff dock, Captura in the centre | Staff phone |
| 9 | Dark side rail | The staff rail | Staff from 1280 px |
| 10 | Segmented pill switch | `PillSwitch`; the family child switch and the teacher's section switch as one track | Space pages, docente |
| 11 | Work card: time, state pill, progress, arrow | `JobPanel` with `Meter` (whole counts in segments), the state pill, `InitialsCluster`, `ArrowCircle` | `/docente` |
| 12 | Dark stat tiles: gauge, bubbles, bars | `StatTiles`, `StatTile`, `Gauge` (one tick per student up to 160), `Bubbles`, `Bars`: each «n de N», the figure decorative and said in words | `/direccion` |
| 13 | Mini month and today's timeline | `DayTimeline` (gallery); the family calendar keeps its month beside the selected day | Gallery, `/calendario` |
| 14 | List row that opens into detail | `ListRow`: initials, name, record line, an arrow or an action that opens in place | `/docente/estudiantes` |
| 15 | Chips and initials clusters | `Pill`, `Initials`, `InitialsCluster` («+n» past four) | Work cards, rows |

**Motion.** CSS only, once on arrival, only under `prefers-reduced-motion: no-preference`: the ring's segments draw, its bubbles settle, meters fill, bars grow, the gauge fades in, the greeting rises, an arrow turns 45° on hover. Never a loop.

**Contrast.** Night text on paper, ground and every stage tint; cream on night and night-soft; on-night-muted on night (tests/design/contrast.test.ts). A figure is never the only carrier of its meaning: the count, the state or the date is in text beside it.

## 16. Administration modules (batch 1, SW-01 to SW-07)

- **Two doors (`/entrar`).** «¿Quién entra?» is answered with two plain panels: the school's logo white on night (families and students) and night on white (the team). No photos on any sign-in page (owner, 24 Dec 2026). The browser remembers the door, not the person.
- **The staff rail** is grouped by kind of work and folds to 68 px. Folded, every item keeps its name for a screen reader, and the rail opens over the page on hover or keyboard focus. The choice is kept in a cookie so the page never jumps. The first four teacher items are the phone's dock: do not reorder them.
- **The home has one first thing.** The headline names it and one 56 px button does it. Only jobs that ask for something now are panels; the rest of the week is one line each. On the family's Inicio, «Hoy» shows a line only when a record says it: no zeros.
- **The pop-up** is a native dialog, one per visit, never again once closed, and always findable later in Comunicación. What leadership approves is the same component the family sees.
- **Family and team never share a surface.** In a case, what the family reads is on ground and paper with its own form; «Solo el equipo» is a separate night panel with its own form. Never a visibility switch inside one composer: a wrong click must not be able to send a note home.
- **One timetable drawing** (`WeekGrid`) for the family, the teacher and the coordinator: a table from 700 px of its container, a list per day under that with today first. Night means today or the hour that is running, nothing else.
- **«Lo que pasó»** (`Chronicle`) is a scroll by month built from records that already exist; the newest month is open. What a child did is in the human voice; what the school did, in the interface's.
- **The phone is the same management space** (owner, 24 Dec 2026), not a long column. A home opens on tiles, two by two: the first job across the full width, the others with icon, count and state. `ModuleGrid` shows every module as an icon on the staff homes, read from the same list as the navigation; «Más» opens the same tiles.
- **The family dock** (`FamilyDock`): Inicio, Horario, Calendario, Mensajes, Cuenta, on every family page and every width. It steps aside for the Momento (`/ventana/*`), which stays a letter.
- **Initials in dense rows.** Attendance shows P · T · FJ · F with the key once above the list; each control keeps its whole name for a screen reader and on hover.

## 17. Syllabus and the two team homes (SW-08)

- **Each subject has its own hand.** `SubjectArt` gives every area one mark and one pattern built from it; the colour stays the stage's. The teacher adds the subject's voice: one sentence, in the human font. No stock images.
- **Paste, sort, check.** A pasted text is sorted by rules while it is typed. The sorter never adds or changes a word; what it cannot place is shown as «Líneas sin lugar», and what is missing is said on its unit. Nothing is sent until those are resolved.
- **State is a mark and a word** (sin empezar, borrador, en revisión, publicado), never a count of progress.
- **The school reads the syllabus; the family reads its short version**: the unit in course and what the child will be able to do. How it is assessed stays with the school.
- **Coordinación** opens on what waits for one person's decision; what is missing comes after it. **Bienestar** opens on what nobody has read, then the open cases; what is already read is folded.
- **Typed text survives a refused save.** Use `KeptInput` and `KeptTextarea` (`src/components/ui/KeptField.tsx`) in every form with a server action that can answer with an error.

## 18. The student's profile (SW-09 to SW-15)

- **The child first.** The name on the stage's colour, then their life at school, then the people around them. Paperwork is last and only the office sees it.
- **What a person may not read is not on the page**, and the page does not say that it exists. «Todavía no hay a quién llamar» is said only to someone who reads that part: to anyone else it would be a false alarm.
- **One row per course, four bimesters side by side** (`CourseRows`). A row opens into the level in words, the teacher's sentence and the evidence. No average, no curve, no other student. On a phone the bimesters stand under the course's name.
- **Every value says who gave it and when**, with the year (`formatDate`).
- **One part at a time.** The family corrects one part on its own page; never one long form. «Sigue igual» is one tap.
- **Beside each part, who reads it**, in one sentence.

## 19. Admission: the invitation and the first Momento (E13-01)

- **They feel the school before they see a price.** No figure, no offer and no urgency on `/invitacion`. After the Momento there is one step: a conversation. Costs and paperwork stay on the public site, linked once.
- **The window is the school's, the name is the child's.** `InvitationHero` shows the campus through the panes and the child's name on the stage's tint (small text never sits on the full red, §2). It opens once, after the press.
- **One question before the visit**, about the child and never about the family: «¿Qué le entusiasma hoy a Olivia?». The person who receives them reads it first.
- **Consent is its own box, empty, and optional.** It says that the visit is the same without it.
- **A first Momento is something seen**, never praise, a diagnosis or a promise of a place. Writer, approver and family see the same component (`FirstMoment`).
- **«El camino»** draws the fourteen grades from the child's own first one. It is a calendar, not a measure: every step a child did not take here is an outline, never a lack.
- **The team sends the link from its own WhatsApp.** The message names the family, never the child.
