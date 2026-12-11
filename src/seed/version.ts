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
export const SEED_FINGERPRINT = "6b9ccca34d92fb7512b5ff84a3524e8d983b947b1a32a5e7657a38bb1a996155";
