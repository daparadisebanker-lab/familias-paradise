import { FamilyScreen, LoadingState, TopBar } from "@/components/ui";

/**
 * Loading UI lives inside each area (not at the root) so the area layout's guard runs
 * before streaming starts: redirects and 404s keep their real HTTP status.
 */
export default function Loading() {
  return (
    <FamilyScreen>
      <TopBar />
      <LoadingState />
    </FamilyScreen>
  );
}
