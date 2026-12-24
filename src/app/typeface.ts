/**
 * Interface typeface: the one setting that chooses the face for buttons, explanations,
 * navigation and body text (DESIGN_GUIDE §2, "the interface"). The human voice (Cormorant
 * Garamond) is fixed; the record (dates, sources, states) is the interface face, smaller.
 *
 * Change a value here, run the gates, and look at a preview: every page follows.
 *
 * - "hanken": Hanken Grotesk, the stand-in the design guide shipped with.
 * - "uncut":  Uncut Sans, the school's brand typeface (SIL OFL 1.1).
 *
 * Uncut Sans has no «º» or «ª», which every «4.º B» needs. `ordinals` says where those two
 * characters come from when the interface is Uncut Sans (ignored for Hanken, which has them):
 *
 * - "derived": drawn from Uncut's own «o» and «a», raised to the height of its superior
 *              figures (scripts/fonts/uncut.py). They match the face; no extra download.
 * - "hanken":  Hanken Grotesk's «º» and «ª» from a file holding only those two characters
 *              (under 1 KB per weight). Use it if the derived pair ever looks wrong.
 *
 * Without either, the browser would take «º» and «ª» from whatever system font it finds.
 */
export type InterfaceTypeface = "hanken" | "uncut";
export type OrdinalSource = "derived" | "hanken";

export const typeface: { interface: InterfaceTypeface; ordinals: OrdinalSource } = {
  interface: "uncut",
  ordinals: "derived",
};

/** Font stacks for places that cannot load the web fonts (e-mail clients). */
export const emailInterfaceStack =
  typeface.interface === "uncut"
    ? "'Uncut Sans', 'Hanken Grotesk', Helvetica, Arial, sans-serif"
    : "'Hanken Grotesk', Helvetica, Arial, sans-serif";
