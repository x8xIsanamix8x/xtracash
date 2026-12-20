import type { NextRequest } from "next/server";

import { authJson } from "@/features/auth/session/server/routeResponses";
import { isUuid } from "@/features/installments/contractValidation";
import { runAuthenticatedInstallmentsOperation } from "@/features/installments/server/installmentsRoute";
import { payTotalDebtInCore, requestTotalDebtOtpInCore } from "@/features/installments/server/totalDebt";
import { isTotalDebtAction, validateTotalDebtRequest } from "@/features/installments/server/totalDebtValidation";

/** Tope del JSON del pago total: no lleva comprobante, solo datos del pago. */
const MAX_TOTAL_DEBT_JSON_BYTES = 4 * 1024;

export async function POST(
  request: NextRequest,
  context: RouteContext<"/api/installments/total-payment/[action]">,
) {
  const { action } = await context.params;
  if (!isTotalDebtAction(action)) return authJson({ error: "not_found" }, 404);

  const idempotencyKey = request.headers.get("Idempotency-Key");
  if (action !== "otp" && !isUuid(idempotencyKey)) {
    return authJson({ error: "invalid_idempotency_key" }, 400);
  }

  let body: unknown;
  try {
    const raw = await request.text();
    if (Buffer.byteLength(raw, "utf8") > MAX_TOTAL_DEBT_JSON_BYTES) {
      return authJson({ error: "invalid_request" }, 400);
    }
    body = JSON.parse(raw) as unknown;
  } catch {
    return authJson({ error: "invalid_request" }, 400);
  }

  const validation = validateTotalDebtRequest(action, body);
  if (!validation.ok) return authJson({ error: validation.error }, 400);

  if (action === "otp") {
    return runAuthenticatedInstallmentsOperation(
      request,
      (accessToken, signal) => requestTotalDebtOtpInCore(accessToken, validation.value, signal),
    );
  }

  return runAuthenticatedInstallmentsOperation(
    request,
    (accessToken, signal) => payTotalDebtInCore(
      accessToken,
      action,
      validation.value,
      idempotencyKey!,
      signal,
    ),
    201,
  );
}
