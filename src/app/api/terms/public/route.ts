import type { NextRequest } from "next/server";

import { authJson } from "@/features/auth/session/server/routeResponses";
import { getPublicTermsFromCore } from "@/features/terms/server/coreTerms";
import { termsFailure } from "@/features/terms/server/termsRoute";

/**
 * Texto de los términos vigentes antes de tener sesión (registro y activación). No usa cookies: Core lo entrega sin
 * token (spec 020, D-09). Igual que las demás rutas de términos, nunca reenvía el cuerpo de Core.
 */
export async function GET(request: NextRequest) {
  try {
    return authJson(await getPublicTermsFromCore(request.signal));
  } catch (error) {
    const failure = termsFailure(error);
    return authJson(failure.body, failure.status);
  }
}
