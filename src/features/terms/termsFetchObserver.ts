import { TERMS_PENDING_STATUS } from "./contract";

/**
 * Si la respuesta es un 428 de un BFF propio (no de los de términos): Core bloqueó la operación
 * porque el cliente tiene términos pendientes.
 */
export function isTermsPendingResponse(input: RequestInfo | URL, status: number, origin: string): boolean {
  if (status !== TERMS_PENDING_STATUS) return false;
  let url: URL;
  try {
    const raw = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    url = new URL(raw, origin);
  } catch {
    return false;
  }
  return url.origin === origin && url.pathname.startsWith("/api/") && !url.pathname.startsWith("/api/terms/");
}

/**
 * Observa las respuestas de `fetch` y llama a `onTermsPending` cuando un BFF propio responde 428. No toca
 * la respuesta: la pantalla que hizo la llamada la recibe igual. Devuelve la función que deja `fetch` como estaba.
 */
export function observeTermsPending(target: typeof globalThis, onTermsPending: () => void): () => void {
  const original = target.fetch;
  const observed: typeof fetch = async (input, init) => {
    const response = await original.call(target, input, init);
    if (isTermsPendingResponse(input, response.status, target.location.origin)) onTermsPending();
    return response;
  };
  target.fetch = observed;
  return () => {
    if (target.fetch === observed) target.fetch = original;
  };
}
