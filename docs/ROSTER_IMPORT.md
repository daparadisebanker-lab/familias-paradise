# Roster import (E1-03)

The office loads the school roster into Familias from CSV files on `/admin/importar`. This document is the column reference; the same table is rendered on that page from `src/lib/admin/roster/format.ts` (`ROSTER_COLUMNS`), which is the source of truth. Fictional sample files are downloadable from the page (`/admin/importar/ejemplo/<archivo>.csv`, from `src/lib/admin/roster/sample.ts`).

## How it works

1. **Upload.** Up to six files, each optional: `secciones`, `personal`, `estudiantes`, `apoderados`, `vinculos`, `asignaciones`, for one school year. UTF-8 (a BOM is fine), comma or semicolon separated, RFC 4180 quoting, first row = column names (case-insensitive). At most 2 MB and 5,000 rows per file.
2. **Dry run.** `dryRunImport` parses and validates every row, then plans against what is on file (read under the admin's own `withActor`). Nothing in the roster is written. The plan is stored in `roster_imports` (status `simulado`) with a report: counts of creates, updates and unchanged rows per entity, every issue with file, line and column, and a signature of the planned changes. The report holds no personal data beyond keys.
3. **Review.** `/admin/importar/<id>` shows the counts, the errors and conflicts, and each change (entity, action, key, changed field names).
4. **Apply.** Allowed only when the report has no issues. `applyImport` locks the import row, re-plans, and refuses with `import_stale` if the signature changed since the dry run (someone edited the roster meanwhile). All writes run in **one transaction** as the admin, so RLS applies and `app.audit_admin_write` records every insert and update (field names, never values). The import then becomes `aplicado` and its payload is cleared.
5. **Re-import.** Keys make imports idempotent: importing the same files again plans only "sin cambios" and writes nothing. A dry run can also be discarded (`descartado`).

## Keys

| Entity | Key |
|---|---|
| Section | (school year, `seccion`) |
| Staff | `correo` (school e-mail, lowercased) |
| Student | `codigo` (the school's own code; stored in `students.external_ref`) |
| Guardian | `codigo` (stored in `guardians.external_ref`) |
| Link | (`codigo_apoderado`, `codigo_estudiante`) |
| Assignment | (`correo`, `seccion`) |

## Validation rules

- Phones are normalised (spaces, dots, hyphens and brackets removed) and must be E.164 (`+51…`).
- E-mails must be valid; dates are `AAAA-MM-DD`; stage is `early_years`, `global_primary` or `global_secondary`; roles are the staff roles (Spanish aliases accepted); codes allow letters, digits, `.`, `_`, `-` (max 40); household is 1–9.
- Duplicates inside a file are errors (`duplicado_en_archivo`).
- References must resolve, either on file or in the same upload: unknown section, staff, guardian or student are errors.
- Conflicts with what is on file: a phone or e-mail already used by another guardian (`contacto_en_uso`) or staff member (`correo_en_uso`); a student without a code who has the same name and birth date as one on file (`posible_duplicado`); a link the office revoked (`vinculo_revocado`, never reopened by an import).
- New guardian–student links are created **unverified**: the office still verifies each one in `/admin/vinculos` (E1-06). Changing a guardian's phone resets their WhatsApp opt-in.

## Columns

### `secciones.csv` — Secciones

| Column | Required | Meaning | Example |
|---|---|---|---|
| `seccion` | yes | Nombre como lo leen las familias. | 4.º B |
| `etapa` | yes | early_years, global_primary o global_secondary. | global_primary |
| `grado` | yes | Grado para los borradores. | 4.º de primaria |
| `tutor_correo` | no | Correo del colegio del tutor. | tutor.ficticio@docentes.example.com |
| `tutor_titulo` | no | Cómo lo nombran las familias: tutora, tutor, maestra o maestro. Vacío conserva el actual; sin dato, el texto es neutro. | tutora |

### `personal.csv` — Personal

| Column | Required | Meaning | Example |
|---|---|---|---|
| `correo` | yes | Correo del colegio. Es la clave. | tutor.ficticio@docentes.example.com |
| `nombre_completo` | yes | Solo lo ve la oficina. | Nombre Ficticio Apellido |
| `nombre_visible` | yes | Como lo ven las familias. | Prof. Nombre F. |
| `rol` | yes | teacher, tutor, coordinator, psychology, leadership o admin. | tutor |
| `telefono` | no | Formato +51… | +51900000999 |
| `activo` | no | si o no. Vacío es si. | si |

### `estudiantes.csv` — Estudiantes

| Column | Required | Meaning | Example |
|---|---|---|---|
| `codigo` | yes | Código del colegio (o de SIEWEB). Es la clave. | EST-0001 |
| `nombres` | yes | — | Nombre |
| `apellidos` | yes | — | Apellido Ficticio |
| `fecha_nacimiento` | no | AAAA-MM-DD. | 2017-05-14 |
| `seccion` | yes | Una sección de este año (en el archivo o ya registrada). | 4.º B |
| `pronombre` | no | él o ella, para los textos a la familia. Vacío conserva el actual; sin dato, el texto es neutro. | ella |

### `apoderados.csv` — Apoderados

| Column | Required | Meaning | Example |
|---|---|---|---|
| `codigo` | yes | Código del colegio. Es la clave. | APO-0001 |
| `nombre_completo` | yes | — | Nombre Ficticio Apellido |
| `nombre_preferido` | no | Cómo le llamamos. | Nombre |
| `telefono` | no | Formato +51…; teléfono o correo, al menos uno. | +51900000998 |
| `correo` | no | — | apoderado.ficticio@familias.example.com |

### `vinculos.csv` — Vínculos

| Column | Required | Meaning | Example |
|---|---|---|---|
| `codigo_apoderado` | yes | — | APO-0001 |
| `codigo_estudiante` | yes | — | EST-0001 |
| `relacion` | yes | madre, padre, abuela, tutor legal… | madre |
| `hogar` | no | 1 a 9. Dos hogares del mismo estudiante usan números distintos. | 1 |

### `asignaciones.csv` — Asignaciones

| Column | Required | Meaning | Example |
|---|---|---|---|
| `correo` | yes | Correo del docente. | docente.ficticio@docentes.example.com |
| `seccion` | yes | — | 4.º B |
| `area` | no | Área que enseña. | Inglés |

## Issue codes

| Code | Message shown to the office |
|---|---|
| `columna_faltante` | Falta una columna obligatoria. |
| `campo_requerido` | Falta un dato obligatorio. |
| `telefono_invalido` | El teléfono debe tener el formato +51 seguido del número. |
| `correo_invalido` | El correo no tiene un formato válido. |
| `fecha_invalida` | La fecha debe ir como AAAA-MM-DD. |
| `etapa_invalida` | La etapa debe ser early_years, global_primary o global_secondary. |
| `rol_invalido` | El rol no existe. |
| `codigo_invalido` | El código solo admite letras, números, punto, guion y guion bajo. |
| `hogar_invalido` | El hogar debe ser un número del 1 al 9. |
| `texto_largo` | El texto es más largo de lo permitido. |
| `duplicado_en_archivo` | Este registro aparece dos veces en el archivo. |
| `titulo_invalido` | El título debe ser tutora, tutor, maestra o maestro. |
| `pronombre_invalido` | El pronombre debe ser él o ella. |
| `seccion_desconocida` | La sección no existe este año ni está en el archivo de secciones. |
| `personal_desconocido` | Ese correo no es de nadie del personal. |
| `apoderado_desconocido` | Ese código de apoderado no existe. |
| `estudiante_desconocido` | Ese código de estudiante no existe. |
| `contacto_en_uso` | Ese teléfono o correo ya es de otro apoderado. |
| `correo_en_uso` | Ese correo ya es de otra persona del personal. |
| `posible_duplicado` | Ya hay un estudiante con el mismo nombre y fecha, sin código. Asígnele el código a mano antes de importar. |
| `vinculo_revocado` | Este vínculo fue retirado por la oficina. Revíselo en Vínculos antes de importar. |
| `sin_contacto` | Cada apoderado necesita un teléfono o un correo. |

## SIEWEB adapter seam (D-01, open)

Whether the roster will come from a SIEWEB export, an API or hand-kept CSVs is open (BACKLOG D-01). The import is built so that a source adapter only has to produce the same input the CSV reader produces:

```ts
// The contract an adapter fulfils (src/lib/admin/roster/import.ts):
parseRosterUploads(files: Partial<Record<RosterFile, string>>, schoolYear: number)
//   -> { payload: RosterPayload; issues: Issue[] }
```

A SIEWEB adapter would map its export (or API response) to the six CSV texts above, or directly to a `RosterPayload` (`src/lib/admin/roster/format.ts`), and hand it to the same planner (`planRoster`) and the same dry-run / apply path. `roster_imports.source` already accepts `sieweb`. Nothing else changes: validation, conflicts, keys, the single transaction and the audit stay the same. Do not let an adapter write to the roster tables directly.
