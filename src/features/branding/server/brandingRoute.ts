import "server-only";

import { NextResponse, type NextRequest } from "next/server";

import type { CoreAuthTokens } from "@/features/auth/session/server/coreAuth";
import { authJson } from "@/features/auth/session/server/routeResponses";
import { refreshAuthSession } from "@/features/auth/session/server/sessionManager";
import {
  clearAuthSessionCookies,
  readAuthCookieSession,
  setAuthSessionCookies,
} from "@/features/auth/session/server/sessionCookies";
import { isCoreTermsPending, termsPendingResponse } from "@/features/terms/server/termsPending";

import { isCompanyId } from "../contract";
import {
  CoreBrandingError,
  getCompanyBrandingFromCore,
  getCompanyLogoFromCore,
} from "./coreBranding";

function unauthenticatedResponse() {
  const response = authJson({ error: "unauthenticated" }, 401);
  clearAuthSessionCookies(response);
  return response;
}

function serviceUnavailableResponse() {
  return authJson({ error: "service_unavailable" }, 503);
}

function failureResponse(error: unknown): NextResponse {
  if (isCoreTermsPending(error)) return termsPendingResponse();
  if (!(error instanceof CoreBrandingError)) return authJson({ error: "upstream_error" }, 502);
  if (error.type === "configuration" || error.type === "network") return serviceUnavailableResponse();
  if (error.type === "http" && (error.status === 403 || error.status === 404)) {
    return authJson({ error: "not_found" }, 404);
  }
  return authJson({ error: "upstream_error" }, 502);
}

function isCoreUnauthorized(error: unknown) {
  return error instanceof CoreBrandingError && error.type === "http" && error.status === 401;
}

async function withRotatedSession(response: NextResponse, tokens: CoreAuthTokens | null) {
  if (tokens === null) return response;
  try {
    await setAuthSessionCookies(response, tokens);
    return response;
  } catch {
    const fallback = serviceUnavailableResponse();
    clearAuthSessionCookies(fallback);
    return fallback;
  }
}

type BrandingOperation = (accessToken: string, signal: AbortSignal) => Promise<NextResponse>;

/** Ejecuta la consulta con la sesión; renueva el token vencido y reintenta una vez ante un 401 de Core. */
async function runAuthenticatedBrandingOperation(
  request: NextRequest,
  operation: BrandingOperation,
): Promise<NextResponse> {
  const cookieSession = await readAuthCookieSession(request);
  if (!cookieSession.ok) {
    return cookieSession.type === "configuration" ? serviceUnavailableResponse() : unauthenticatedResponse();
  }

  let accessToken = cookieSession.session.accessToken;
  let refreshUsed = false;
  let rotatedTokens: CoreAuthTokens | null = null;

  const refresh = async () => {
    refreshUsed = true;
    const refreshResult = await refreshAuthSession(request);
    if (!refreshResult.ok) {
      return refreshResult.type === "invalid" ? unauthenticatedResponse() : serviceUnavailableResponse();
    }
    rotatedTokens = refreshResult.tokens;
    accessToken = refreshResult.tokens.accessToken;
    return null;
  };

  if (!accessToken || cookieSession.session.marker.accessExpiresAt <= Date.now()) {
    const refreshFailure = await refresh();
    if (refreshFailure) return refreshFailure;
  }

  try {
    return withRotatedSession(await operation(accessToken!, request.signal), rotatedTokens);
  } catch (error) {
    if (!isCoreUnauthorized(error)) return withRotatedSession(failureResponse(error), rotatedTokens);
    if (refreshUsed) return unauthenticatedResponse();

    const refreshFailure = await refresh();
    if (refreshFailure) return refreshFailure;

    try {
      return withRotatedSession(await operation(accessToken!, request.signal), rotatedTokens);
    } catch (retryError) {
      if (isCoreUnauthorized(retryError)) return unauthenticatedResponse();
      return withRotatedSession(failureResponse(retryError), rotatedTokens);
    }
  }
}

export async function handleCompanyBrandingRequest(request: NextRequest, empresaId: string) {
  if (!isCompanyId(empresaId)) return authJson({ error: "invalid_request" }, 400);
  return runAuthenticatedBrandingOperation(request, async (accessToken, signal) => {
    const branding = await getCompanyBrandingFromCore(accessToken, empresaId, signal);
    return authJson({ branding });
  });
}

export async function handleCompanyLogoRequest(request: NextRequest, empresaId: string) {
  if (!isCompanyId(empresaId)) return authJson({ error: "invalid_request" }, 400);
  return runAuthenticatedBrandingOperation(request, async (accessToken, signal) => {
    const logo = await getCompanyLogoFromCore(accessToken, empresaId, signal);
    return new NextResponse(logo.bytes, {
      status: 200,
      headers: {
        "Content-Type": logo.contentType,
        "Content-Length": String(logo.bytes.byteLength),
        // Privado y revalidado en cada apertura: un cambio en el backoffice se ve la próxima vez.
        "Cache-Control": "private, no-cache",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; sandbox",
        "Cross-Origin-Resource-Policy": "same-origin",
      },
    });
  });
}
