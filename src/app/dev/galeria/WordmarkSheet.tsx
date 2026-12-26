/* eslint-disable @next/next/no-img-element -- static brand SVGs shown as files, no optimiser */
import { Record, StaffMark, TopBar, Wordmark } from "@/components/ui";
import { WordmarkLine } from "@/components/ui/WordmarkLine";

/** Cap height of «Paradise» in the stacked wordmark at 56 px: the clear space (24 px). */
const CLEAR = Math.round((56 * 700) / 1680);

/**
 * The «Familias Paradise» wordmark (DESIGN_GUIDE §2, Wordmark): both forms on both
 * surfaces, the clear space, the minimum sizes, the bar, the lockup with the school's
 * imagotype and the app icon. The files are in public/brand/familias.
 */
export function WordmarkSheet() {
  return (
    <div className="flex flex-col gap-8">
      <div className="grid grid-cols-1 tablet:grid-cols-2">
        <div className="flex flex-col items-start gap-8 bg-paper p-8 text-night">
          <Wordmark height={56} />
          <WordmarkLine height={20} />
        </div>
        <div className="flex flex-col items-start gap-8 bg-night p-8 text-on-night">
          <Wordmark height={56} />
          <WordmarkLine height={20} />
        </div>
      </div>

      <div className="flex flex-wrap items-end gap-12">
        <figure className="m-0 flex flex-col gap-2">
          <div className="self-start bg-paper" style={{ padding: CLEAR }}>
            <Wordmark height={56} />
          </div>
          <figcaption>
            <Record>Espacio libre · la altura de la P en cada lado</Record>
          </figcaption>
        </figure>
        <figure className="m-0 flex flex-col gap-2">
          <div className="flex items-end gap-6">
            <Wordmark height={22} />
            <WordmarkLine height={11} />
          </div>
          <figcaption>
            <Record>Mínimo · apilada 22 px (6 mm) · horizontal 11 px (3 mm)</Record>
          </figcaption>
        </figure>
      </div>

      <div className="flex flex-col">
        <div className="bg-ground">
          <TopBar right="Sem 13 · 24–28 may" />
        </div>
        <div className="bg-night text-on-night">
          <TopBar left={<StaffMark team="Coordinación" />} />
        </div>
      </div>

      <figure className="m-0 flex flex-col gap-2">
        <div className="grid grid-cols-1 lg:grid-cols-2">
          <div className="bg-paper p-6">
            <img
              src="/brand/familias/familias-con-imagotipo-crema.svg"
              alt="Familias Paradise, con el imagotipo de Paradise International College"
              width={277}
              height={64}
              className="block h-[64px] w-auto"
            />
          </div>
          <div className="bg-night p-6">
            <img
              src="/brand/familias/familias-con-imagotipo-noche.svg"
              alt="Familias Paradise, con el imagotipo de Paradise International College"
              width={277}
              height={64}
              className="block h-[64px] w-auto"
            />
          </div>
        </div>
        <figcaption>
          <Record>Junto al imagotipo · el imagotipo no se redibuja</Record>
        </figcaption>
      </figure>

      <figure className="m-0 flex flex-col gap-2">
        <div className="flex items-end gap-6">
          <img src="/icon.svg" alt="Ícono de la aplicación" width={96} height={96} />
          <img
            src="/icon-maskable.svg"
            alt="Ícono adaptable, recortado en círculo"
            width={96}
            height={96}
            style={{ clipPath: "circle(50%)" }}
          />
          <img src="/icon.svg" alt="" width={48} height={48} />
        </div>
        <figcaption>
          <Record>Ícono · 96 y 48 px · el adaptable deja la marca en su zona segura</Record>
        </figcaption>
      </figure>
    </div>
  );
}
