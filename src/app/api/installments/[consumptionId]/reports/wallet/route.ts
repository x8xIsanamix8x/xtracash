import type { NextRequest } from "next/server";

import { authJson } from "@/features/auth/session/server/routeResponses";
import { isUuid } from "@/features/installments/contractValidation";
import { createWalletInstallmentReportInCore } from "@/features/installments/server/coreInstallments";
import {
  readReportRequest,
  runAuthenticatedInstallmentsOperation,
} from "@/features/installments/server/installmentsRoute";
import { validateWalletInstallmentReportRequest } from "@/features/installments/server/requestValidation";

/** 1dfppz4ky1p: cuotas del marketplace pagadas con wallet USDT. */
export async function POST(
  request: NextRequest,
  context: RouteContext<"/api/installments/[consumptionId]/reports/wallet">,
) {
  const { consumptionId } = await context.params;
  if (!isUuid(consumptionId)) {
    return authJson({ error: "consumption_not_found" }, 404);
  }

  const requestResult = await readReportRequest(request);
  if (!requestResult.ok) {
    return authJson(
      { error: requestResult.error },
      requestResult.error === "payment_support_too_large" ? 413 : 400,
    );
  }
  const validation = validateWalletInstallmentReportRequest(requestResult.body);
  if (!validation.ok) return authJson({ error: "invalid_request" }, 400);

  return runAuthenticatedInstallmentsOperation(
    request,
    (accessToken, signal) => createWalletInstallmentReportInCore(
      accessToken,
      consumptionId,
      validation.value,
      signal,
    ),
    201,
  );
}
