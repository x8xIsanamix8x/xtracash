import "server-only";

import type { NextRequest } from "next/server";

import { authJson } from "@/features/auth/session/server/routeResponses";

import { isUuid } from "../contractValidation";
import {
  assertMobilePaymentAccessWithCore,
  CoreMobilePaymentError,
  confirmMobilePaymentWithCore,
} from "./coreMobilePayment";
import { getWalletLinesFromCore } from "@/features/home/server/coreWalletLines";
import {
  mobilePaymentOperationResponse,
  runAuthenticatedMobilePaymentOperation,
} from "./mobilePaymentRoute";

export async function handleConfirmMobilePayment(
  request: NextRequest,
  operationId: string,
) {
  if (!isUuid(operationId)) {
    return authJson({ error: "invalid_request" }, 400);
  }

  return runAuthenticatedMobilePaymentOperation(
    request,
    async (accessToken, signal) => {
      const lineaId = request.nextUrl.searchParams.get("lineaId");
      const lines = await getWalletLinesFromCore(accessToken, signal);
      const selectedLine = lineaId
        ? lines.find((line) => line.lineaId === lineaId)
        : lines.length === 1 ? lines[0] : null;
      if (lines.length > 1 && !selectedLine) throw new CoreMobilePaymentError("http", 409, "Selecciona una línea para continuar.");
      if (lineaId && !selectedLine) throw new CoreMobilePaymentError("http", 400, "La línea seleccionada no está disponible.");
      await assertMobilePaymentAccessWithCore(accessToken, signal, selectedLine?.lineaId);
      const confirmation = await confirmMobilePaymentWithCore(
        accessToken,
        operationId,
        signal,
      );

      return mobilePaymentOperationResponse(
        confirmation,
        confirmation.isPending ? 202 : 200,
      );
    },
  );
}
