import "server-only";

/** Demo tooling that needs the driver lifecycle (used by /dev only). */
export { resetLocalDemoDatabase } from "./internal/connection";
