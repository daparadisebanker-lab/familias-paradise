/**
 * The calendar (owner's brief §4): the event model, month layout, the next Momento, merging
 * sources, filtering by audience and the source line. Pure and client-safe, except
 * `./sources` (reads content/calendar/*.json; import it from server code).
 */
export * from "./types";
export * from "./month";
export * from "./momento";
export * from "./events";
