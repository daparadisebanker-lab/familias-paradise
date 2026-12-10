import { env } from "@/lib/env";
import type { JobDefinition } from "@/lib/jobs";
import { getMessenger } from "@/lib/ports";

import { deliveryJobKey, runDelivery } from "./job";

/**
 * Job `entregar-ventanas` (E5-02). crons.json schedules it every five minutes on Friday from
 * 4:00 p. m. Lima and hourly otherwise (retries, fallbacks, quiet hours). The key is the
 * five-minute slot, so a retried cron call for the same slot does nothing; the send itself
 * is idempotent at the message level whatever the key.
 */
export const deliveryJob: JobDefinition = {
  key: deliveryJobKey,
  run: async (clock) => ({
    ...(await runDelivery({ clock, messenger: getMessenger(), appUrl: env().APP_URL })),
  }),
};
