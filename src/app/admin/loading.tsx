import { STAFF_GUTTER } from "@/components/shell/StaffShell";
import { LoadingState } from "@/components/ui";

/** Inside the staff shell: the skeleton starts at the pages' own left edge. */
export default function Loading() {
  return <LoadingState className={STAFF_GUTTER} />;
}
