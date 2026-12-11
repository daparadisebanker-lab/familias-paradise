"use client";

/** Prints the page (the print styles keep the record only). Hidden on paper. */
export function PrintButton({ label = "Imprimir este resumen" }: { label?: string }) {
  return (
    <button
      type="button"
      data-print="hide"
      onClick={() => window.print()}
      className="inline-flex min-h-[48px] items-center justify-center self-start rounded-pill border border-night bg-transparent px-6 text-[15px] font-medium text-night transition-state hover:bg-paper active:scale-[0.98]"
    >
      {label}
    </button>
  );
}
