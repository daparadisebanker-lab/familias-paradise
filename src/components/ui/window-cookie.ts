/**
 * Session cookie listing the windows already opened in this browser session (no expiry, so
 * it ends with the session). WindowHero writes it; a page reads it to render a returning
 * visit with the window already open. Plain module: safe to import on the server.
 */
export const OPENED_WINDOWS_COOKIE = "fp_opened";

/** True when the cookie value lists this window. */
export function wasOpenedThisSession(cookieValue: string | undefined, windowId: string): boolean {
  if (!cookieValue) return false;
  return decodeURIComponent(cookieValue).split(".").includes(windowId);
}
