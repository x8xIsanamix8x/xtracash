import { NextResponse, type NextRequest } from "next/server";

import { authJson } from "@/features/auth/session/server/routeResponses";
import { getPublicTermsPdfFromCore } from "@/features/terms/server/coreTerms";
import { termsFailure } from "@/features/terms/server/termsRoute";

/**
 * PDF de los términos vigentes para descargar (core spec 020, D-17): lo arma Core y la app solo lo reenvía. Sin
 * cookies, como el texto público. Los errores salen igual que en `/api/terms/public`, sin el cuerpo de Core.
 */
export async function GET(request: NextRequest) {
  try {
    const pdf = await getPublicTermsPdfFromCore(request.signal);
    return new NextResponse(pdf.bytes, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${pdf.fileName}"`,
        "Cache-Control": "public, max-age=60",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    const failure = termsFailure(error);
    return authJson(failure.body, failure.status);
  }
}
