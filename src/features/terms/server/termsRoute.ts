import "server-only";

import type { NextRequest, NextResponse } from "next/server";

import type { CoreAuthTokens } from "@/features/auth/session/server/coreAuth";
import { authJson } from "@/features/auth/session/server/routeResponses";
import { refreshAuthSession } from "@/features/auth/session/server/sessionManager";
import {
  clearAuthSessionCookies,
  readAuthCookieSession,
  setAuthSessionCookies,
} from "@/features/auth/session/server/sessionCookies";

import { CoreTermsError } from "./coreTerms";

type AuthenticatedOperation<T> = (accessToken: string, signal: AbortSignal) => Promise<T>;

function unauthenticatedResponse() {
  const response = authJson({ error: "unauthenticated" }, 401);
  clearAuthSessionCookies(response);
  return response;
}

function serviceUnavailableResponse() {
  return authJson({ error: "service_unavailable" }, 503);
}

/** Traduce el error de Core a la respuesta del BFF; nunca reenvía el cuerpo de Core. */
export function termsFailure(error: unknown): Readonly<{ status: number; body: { error: string } }> {
  if (!(error instanceof CoreTermsError)) return { status: 503, body: { error: "service_unavailable" } };
  if (error.type === "configuration" || error.type === "network") {
    return { status: 503, body: { error: "service_unavailable" } };
  }
  if (error.type === "protocol") return { status: 502, body: { error: "invalid_upstream_response" } };

  const status = error.status ?? 0;
  if (status === 404 && error.code === "SIN_TERMINOS") return { status: 404, body: { error: "no_terms" } };
  if (status === 404 && error.code === "CUENTA_NO_ENCONTRADA") {
    return { status: 404, body: { error: "account_not_found" } };
  }
  if (status === 409 && error.code === "VERSION_NO_VIGENTE") {
    return { status: 409, body: { error: "version_outdated" } };
  }
  if (status === 400) return { status: 400, body: { error: "invalid_request" } };
  if (status === 429 || status >= 500) return { status: 503, body: { error: "service_unavailable" } };
  return { status: 502, body: { error: "upstream_error" } };
}

function failureResponse(error: unknown) {
  const failure = termsFailure(error);
  return authJson(failure.body, failure.status);
}

function isCoreUnauthorized(error: unknown) {
  return error instanceof CoreTermsError && error.type === "http" && error.status === 401;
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

/**
 * Ejecuta una operación de términos contra Core con el token de la sesión. Si el token venció lo
 * renueva antes; si Core responde 401, renueva una vez y reintenta.
 */
export async function runAuthenticatedTermsOperation<T>(
  request: NextRequest,
  operation: AuthenticatedOperation<T>,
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

  const execute = async () => authJson(await operation(accessToken!, request.signal));

  try {
    return withRotatedSession(await execute(), rotatedTokens);
  } catch (error) {
    if (!isCoreUnauthorized(error)) return withRotatedSession(failureResponse(error), rotatedTokens);
    if (refreshUsed) return unauthenticatedResponse();

    const refreshFailure = await refresh();
    if (refreshFailure) return refreshFailure;

    try {
      return withRotatedSession(await execute(), rotatedTokens);
    } catch (retryError) {
      if (isCoreUnauthorized(retryError)) return unauthenticatedResponse();
      return withRotatedSession(failureResponse(retryError), rotatedTokens);
    }
  }
}
