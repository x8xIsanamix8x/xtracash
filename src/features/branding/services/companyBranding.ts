import { isCompanyId, readBrandingResponse, type CompanyBranding } from "../contract";

/**
 * Consulta la personalización de una empresa. Cualquier fallo (red, sesión, términos pendientes,
 * respuesta inválida) devuelve null: la app sigue con su marca base y nunca se bloquea por esto.
 */
export async function fetchCompanyBranding(
  empresaId: string,
  signal: AbortSignal,
): Promise<CompanyBranding | null> {
  if (!isCompanyId(empresaId)) return null;
  try {
    const response = await fetch(`/api/branding/${encodeURIComponent(empresaId)}`, {
      cache: "no-store",
      credentials: "same-origin",
      signal,
    });
    if (!response.ok) return null;
    return readBrandingResponse(await response.json(), empresaId);
  } catch {
    return null;
  }
}
