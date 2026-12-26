import { LoadingState, Page, TopBar } from "@/components/ui";

/**
 * Loading UI lives inside each area (not at the root) so the area layout's guard runs
 * before streaming starts: redirects and 404s keep their real HTTP status. Same frame as the
 * page it stands in for (Page margins, the bar at the same edge), so nothing jumps.
 */
export default function Loading() {
  return (
    <Page>
      <TopBar className="px-0" />
      <LoadingState className="px-0" />
    </Page>
  );
}
