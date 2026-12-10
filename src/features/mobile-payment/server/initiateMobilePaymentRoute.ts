import "server-only";

import type { NextRequest } from "next/server";

import { authJson } from "@/features/auth/session/server/routeResponses";

import {
  assertMobilePaymentAccessWithCore,
  CoreMobilePaymentError,
  initiateMobilePaymentWithCore,
} from "./coreMobilePayment";
import { runAuthenticatedMobilePaymentOperation } from "./mobilePaymentRoute";
import { parseInitiatePaymentRequest } from "./requestValidation";
import { getWalletLinesFromCore } from "@/features/home/server/coreWalletLines";

export async function handleInitiateMobilePayment(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return authJson({ error: "invalid_request" }, 400);
  }

  const paymentRequest = parseInitiatePaymentRequest(body);
  if (paymentRequest === null) {
    return authJson({ error: "invalid_request" }, 400);
  }

  return runAuthenticatedMobilePaymentOperation(
    request,
    async (accessToken, signal) => {
      const lines = await getWalletLinesFromCore(accessToken, signal);
      const selectedLine = paymentRequest.lineaId
        ? lines.find((line) => line.lineaId === paymentRequest.lineaId)
        : lines.length === 1 ? lines[0] : null;
      if (lines.length > 1 && !selectedLine) throw new CoreMobilePaymentError("http", 409, "Selecciona una línea para continuar.");
      if (paymentRequest.lineaId && !selectedLine) throw new CoreMobilePaymentError("http", 400, "La línea seleccionada no está disponible.");
      await assertMobilePaymentAccessWithCore(accessToken, signal, selectedLine?.lineaId);
      return initiateMobilePaymentWithCore(
        accessToken,
        { ...paymentRequest, ...(selectedLine ? { lineaId: selectedLine.lineaId } : {}) },
        signal,
      );
    },
  );
}
