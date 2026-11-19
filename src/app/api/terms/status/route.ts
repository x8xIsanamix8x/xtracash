import type { NextRequest } from "next/server";

import { getTermsStatusFromCore } from "@/features/terms/server/coreTerms";
import { runAuthenticatedTermsOperation } from "@/features/terms/server/termsRoute";

export async function GET(request: NextRequest) {
  return runAuthenticatedTermsOperation(request, async (accessToken, signal) => ({
    pending: await getTermsStatusFromCore(accessToken, signal),
  }));
}
