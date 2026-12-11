/**
 * The row container every staff screen shares: the bar, the navigation and the page all
 * start at the same left edge: 24 px up to 1023 px, 48 px from 1024 px (the pages of every
 * staff area use these margins). `STAFF_ROW` keeps the content to 1200 px;
 * an area that passes `width="full"` gets 1440 px (the telar's whole year fits on a desktop).
 * Pages put `STAFF_GUTTER` on their <main> so their content lines up with the bar.
 *
 * Its own module, free of server code, so a client boundary (`docente/error.tsx`) can use
 * the margins without pulling the shell's live layer (server only) into the client.
 */
export const STAFF_ROW = "mx-auto w-full max-w-[1200px]";
export const STAFF_GUTTER = "px-6 lg:px-12";
