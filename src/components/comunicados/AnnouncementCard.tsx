import { cn, Eyebrow } from "@/components/ui";
import { SchoolPhoto } from "@/components/ui/SchoolPhoto";
import { PHOTOS, stagePhoto } from "@/content/photos";
import { KIND_LABEL, type Announcement } from "@/lib/announcements/model";

/**
 * An announcement exactly as a family reads it (SW-03): the pop-up on Inicio, leadership's
 * approval and the preview while it is written all draw this one component, so what is
 * approved is what arrives. An invitation opens a window onto the school; a plain
 * announcement is words only.
 */
export function AnnouncementCard({
  a,
  titleId,
  as: Title = "h3",
  opens = false,
  children,
}: {
  a: Pick<Announcement, "kind" | "title" | "body" | "stage">;
  titleId?: string;
  as?: "h2" | "h3";
  /** The pop-up: the invitation's shutters open as it appears. */
  opens?: boolean;
  /** The actions under the text. */
  children?: React.ReactNode;
}) {
  const invites = a.kind === "invitacion";
  return (
    <div
      data-announcement-card
      className={cn(
        "flex flex-col overflow-hidden rounded-panel",
        invites ? "bg-night text-on-night" : "bg-paper text-night",
      )}
    >
      {invites ? (
        <SchoolPhoto
          photo={a.stage ? stagePhoto(a.stage) : PHOTOS["campus-05-cancha-a"]}
          ratio="fill"
          sizes="(min-width: 600px) 560px, 100vw"
          frameClassName="h-[160px]! rounded-none! tablet:h-[200px]!"
          className="[&_figcaption]:px-6 [&_figcaption_span]:text-on-night-muted"
        >
          {opens ? (
            <>
              <span
                aria-hidden="true"
                className="shutter-l absolute inset-y-0 left-0 w-1/2 bg-night"
              />
              <span
                aria-hidden="true"
                className="shutter-r absolute inset-y-0 right-0 w-1/2 bg-night"
              />
            </>
          ) : null}
        </SchoolPhoto>
      ) : null}
      <div className="flex flex-col gap-4 p-6 tablet:p-8">
        <Eyebrow tone={invites ? "on-night" : undefined}>{KIND_LABEL[a.kind]} del colegio</Eyebrow>
        <Title
          id={titleId}
          className="m-0 font-voice text-38 leading-[1.05] font-semibold tracking-[-0.01em] text-balance break-words"
        >
          {a.title || "El título del comunicado"}
        </Title>
        <p className="m-0 max-w-[56ch] break-words whitespace-pre-line">
          {a.body || "Aquí se lee el texto, como lo verá cada familia."}
        </p>
        {children}
      </div>
    </div>
  );
}
