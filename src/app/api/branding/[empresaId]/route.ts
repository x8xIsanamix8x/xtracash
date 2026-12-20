import type { NextRequest } from "next/server";

import { handleCompanyBrandingRequest } from "@/features/branding/server/brandingRoute";

export async function GET(request: NextRequest, context: RouteContext<"/api/branding/[empresaId]">) {
  const { empresaId } = await context.params;
  return handleCompanyBrandingRequest(request, empresaId);
}
