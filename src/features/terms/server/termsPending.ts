import "server-only";

import { authJson } from "@/features/auth/session/server/routeResponses";

import { TERMS_PENDING_ERROR, TERMS_PENDING_STATUS } from "../contract";

/** Core respondió 428 TERMINOS_PENDIENTES: el cliente debe aceptar los términos vigentes antes de operar. */
export function isCoreTermsPending(error: unknown): boolean {
  return Boolean(error && typeof error === "object"
    && (error as { status?: unknown }).status === TERMS_PENDING_STATUS);
}

/** Respuesta uniforme de los BFF ante el 428 de Core; la app abre el aviso de términos al verla. */
export function termsPendingResponse() {
  return authJson({ error: TERMS_PENDING_ERROR }, TERMS_PENDING_STATUS);
}
