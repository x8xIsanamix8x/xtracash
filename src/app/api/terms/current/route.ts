import type { NextRequest } from "next/server";

import { getCurrentTermsFromCore } from "@/features/terms/server/coreTerms";
import { runAuthenticatedTermsOperation } from "@/features/terms/server/termsRoute";

export async function GET(request: NextRequest) {
  return runAuthenticatedTermsOperation(request, getCurrentTermsFromCore);
}
