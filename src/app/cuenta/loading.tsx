import { LoadingState, Page, TopBar } from "@/components/ui";

/** The account frame (AccountScreen): Page margins, the bar at the same edge. */
export default function Loading() {
  return (
    <Page>
      <TopBar className="px-0" />
      <LoadingState className="px-0" />
    </Page>
  );
}
