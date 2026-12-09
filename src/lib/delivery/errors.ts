/**
 * A send that did not clearly succeed. `code` is a short machine code that is safe to store
 * and log: never the provider's free text, which can echo the address.
 *
 *   retryable  the provider refused it in a way worth trying again on the same channel;
 *              otherwise the job moves on (e-mail fallback, or reports it).
 *   uncertain  the provider may have accepted it (timeout, connection cut after sending).
 *              The job never re-sends such a message: at most once, then a person checks.
 */
export class MessengerError extends Error {
  constructor(
    readonly code: string,
    readonly retryable: boolean,
    readonly uncertain = false,
  ) {
    super(`${code}: message not sent`);
    this.name = "MessengerError";
  }
}

export function classifySendError(error: unknown): {
  code: string;
  retryable: boolean;
  uncertain: boolean;
} {
  if (error instanceof MessengerError) {
    return { code: error.code, retryable: error.retryable, uncertain: error.uncertain };
  }
  const message = error instanceof Error ? error.message : "";
  const own = /^([a-z_]+):/.exec(message)?.[1];
  // Unknown failures before any provider call (fixture, validation) are worth one more try.
  return { code: (own ?? "send_failed").slice(0, 80), retryable: true, uncertain: false };
}

/** Errors from fetch: did the request certainly not reach the provider? */
const NOT_SENT = new Set(["ENOTFOUND", "EAI_AGAIN", "ECONNREFUSED", "UND_ERR_CONNECT_TIMEOUT"]);

export function networkError(prefix: string, error: unknown): MessengerError {
  const cause = (error as { cause?: { code?: unknown } } | null)?.cause;
  const code = typeof cause?.code === "string" ? cause.code : null;
  if (code && NOT_SENT.has(code)) return new MessengerError(`${prefix}_unreachable`, true);
  // Timeouts and cut connections: the provider may have accepted the message.
  return new MessengerError(`${prefix}_network`, false, true);
}
