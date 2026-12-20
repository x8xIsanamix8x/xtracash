import type { NextRequest } from "next/server";

import { handleCompanyLogoRequest } from "@/features/branding/server/brandingRoute";

export async function GET(request: NextRequest, context: RouteContext<"/api/branding/[empresaId]/logo">) {
  const { empresaId } = await context.params;
  return handleCompanyLogoRequest(request, empresaId);
}
