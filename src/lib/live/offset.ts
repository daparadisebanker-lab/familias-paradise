/**
 * The request clock minus the real clock, in ms (demo time travel moves the first). Client
 * components add it to Date.now() so the times they print match the page's.
 */
export function clockOffsetMs(now: Date, real = Date.now()): number {
  return now.getTime() - real;
}
