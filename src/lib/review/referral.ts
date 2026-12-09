/**
 * When must Psicología be informed of a hard week? (spec §13, BACKLOG D-06)
 *
 * ┌──────────────────────────────────────────────────────────────────────────────────┐
 * │ PLACEHOLDER RULE — decision D-06 (hard-news protocol) is OPEN.                   │
 * │ Until the school decides, every hard week is referred to Psicología when the     │
 * │ tutor saves it. The mechanism (a `psychology_referrals` row, read by Psicología,  │
 * │ acknowledged by them) is final; only `referralRule` changes when D-06 closes.     │
 * └──────────────────────────────────────────────────────────────────────────────────┘
 */
export const REFERRAL_RULE_IS_PLACEHOLDER = true;

export interface ReferralDecision {
  required: boolean;
  /** Stored in psychology_referrals.reason (3–300 characters). No content about the child. */
  reason: string;
}

export function referralRule(input: { stageVariant: "dificil" }): ReferralDecision {
  return {
    required: input.stageVariant === "dificil",
    reason: "Protocolo de semana difícil: informar a Psicología. Regla provisional (D-06).",
  };
}
