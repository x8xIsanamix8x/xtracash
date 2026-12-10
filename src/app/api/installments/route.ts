import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

import { isUuid } from "@/features/installments/contractValidation";
import { getInstallmentsFromCore } from "@/features/installments/server/coreInstallments";
import { runAuthenticatedInstallmentsOperation } from "@/features/installments/server/installmentsRoute";

export async function GET(request: NextRequest) {
  const lineaId = request.nextUrl.searchParams.get("lineaId");
  if (lineaId !== null && !isUuid(lineaId)) {
    return NextResponse.json({ error: "invalid_line" }, { status: 400 });
  }
  return runAuthenticatedInstallmentsOperation(
    request,
    (accessToken, signal) => getInstallmentsFromCore(accessToken, signal, lineaId),
  );
}
