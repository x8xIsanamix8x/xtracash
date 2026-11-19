import type { NextRequest } from "next/server";

import { authJson } from "@/features/auth/session/server/routeResponses";
import { isUuid } from "@/features/installments/contractValidation";
import { createInstallmentReportInCore } from "@/features/installments/server/coreInstallments";
import {
  readReportRequest,
  runAuthenticatedInstallmentsOperation,
} from "@/features/installments/server/installmentsRoute";
import { validateCreateInstallmentReportRequest } from "@/features/installments/server/requestValidation";

export async function POST(
  request: NextRequest,
  context: RouteContext<"/api/installments/[consumptionId]/reports">,
) {
  const { consumptionId } = await context.params;
  if (!isUuid(consumptionId)) {
    return authJson({ error: "consumption_not_found" }, 404);
  }

  const requestResult = await readReportRequest(request);
  const validation = requestResult.ok
    ? validateCreateInstallmentReportRequest(requestResult.body)
    : requestResult;
  if (!validation.ok) {
    return authJson(
      { error: validation.error },
      validation.error === "payment_support_too_large" ? 413 : 400,
    );
  }

  return runAuthenticatedInstallmentsOperation(
    request,
    (accessToken, signal) => createInstallmentReportInCore(
      accessToken,
      consumptionId,
      validation.value,
      signal,
    ),
    201,
  );
}
