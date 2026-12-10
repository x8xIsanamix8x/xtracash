const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Id de una versión de términos tal como lo da Core (UUID). */
export function isTermsVersionId(value: unknown): value is string {
  return typeof value === "string" && UUID_PATTERN.test(value);
}

/** Código con el que los BFF avisan que Core bloqueó la operación por términos pendientes (428). */
export const TERMS_PENDING_ERROR = "terms_pending";
export const TERMS_PENDING_STATUS = 428;
