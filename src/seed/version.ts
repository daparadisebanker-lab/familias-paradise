/**
 * The version of the fictional seed, stored in public.demo_seed by the seed itself.
 *
 * Bump it whenever the seed's content changes (src/seed/**): the hosted demo
 * (`pnpm db:hosted`, ARCHITECTURE.md §14) compares it with the stored one and, only when both
 * demo flags are set, clears the demo data and loads the new seed. A test fingerprints the
 * seed's content (SEED_FINGERPRINT below), so a content change without a bump fails CI.
 */
export const SEED_VERSION = "2027.4";

/**
 * seedFingerprint() of the content SEED_VERSION names. When a test reports a new fingerprint,
 * bump SEED_VERSION and paste the new value here, in the same commit.
 */
export const SEED_FINGERPRINT = "4c235406d0628bf1037948ce8b7dc7d79f520d15570171d5646646b1e75d72fa";
