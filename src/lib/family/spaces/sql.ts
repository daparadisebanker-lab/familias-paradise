/**
 * The delivered states of a Momento (public.windows.status). Every family read names them
 * itself, as src/lib/family/queries.ts does, so a policy change can never put a draft on a
 * family page.
 */
export const DELIVERED = "('entregado', 'abierto', 'respondido')";
