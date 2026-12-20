import type { NextRequest } from "next/server";

import { authJson } from "@/features/auth/session/server/routeResponses";
import { isCalendarDate } from "@/features/installments/calendarDate";
import { isUuid } from "@/features/installments/contractValidation";
import { runAuthenticatedInstallmentsOperation } from "@/features/installments/server/installmentsRoute";
import { getTotalDebtQuoteFromCore } from "@/features/installments/server/totalDebt";

export async function GET(request: NextRequest) {
  const lineaId = request.nextUrl.searchParams.get("lineaId");
  const paymentDate = request.nextUrl.searchParams.get("paymentDate");
  if (!isUuid(lineaId) || (paymentDate !== null && !isCalendarDate(paymentDate))) {
    return authJson({ error: "invalid_request" }, 400);
  }

  return runAuthenticatedInstallmentsOperation(
    request,
    (accessToken, signal) => getTotalDebtQuoteFromCore(accessToken, lineaId, paymentDate, signal),
  );
}
