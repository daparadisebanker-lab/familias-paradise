import { WordmarkArt, type WordmarkProps } from "./Wordmark";
import { WORDMARK_HORIZONTAL } from "./wordmark-horizontal";

/** «Familias Paradise» on one line (DESIGN_GUIDE §2, Wordmark). Minimum 11 px high. */
export function WordmarkLine({ height = 14, ...props }: WordmarkProps) {
  return <WordmarkArt art={WORDMARK_HORIZONTAL} form="horizontal" height={height} {...props} />;
}
