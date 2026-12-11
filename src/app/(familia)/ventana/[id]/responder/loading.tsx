import { LoadingState, Page, TopBar } from "@/components/ui";

/**
 * Loading UI lives inside each area (not at the root) so the area layout's guard runs
 * before streaming starts: redirects and 404s keep their real HTTP status. Same frame as the
 * page it stands in for (Page margins, the bar at the same edge), so nothing jumps.
 *
 * Only the reply page has one: the Momento page above it is sent whole, so its document
 * stays within its 300 KB budget (docs/ARCHITECTURE.md §7, «Keep loading.tsx inside each
 * area»).
 */
export default function Loading() {
  return (
    <Page>
      <TopBar className="px-0" />
      <LoadingState className="px-0" />
    </Page>
  );
}
