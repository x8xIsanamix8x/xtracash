import { expect, test } from "@playwright/test";

// SPEC-01 · Rutas reales del BFF de términos: lo que se resuelve antes de llamar a Core.
const VERSION_ID = "0b6f8e0e-5a3c-4c1e-9f7a-1d2e3f4a5b6c";

test.describe("BFF de términos", () => {
  for (const path of ["status", "current"]) {
    test(`${path}: sin sesión responde 401 sin cachear`, async ({ request }) => {
      const response = await request.get(`/api/terms/${path}`);
      expect(response.status()).toBe(401);
      expect(await response.json()).toEqual({ error: "unauthenticated" });
      expect(response.headers()["cache-control"]).toContain("no-store");
    });
  }

  test("acceptance: otro origen responde 403", async ({ request }) => {
    const response = await request.post("/api/terms/acceptance", {
      data: { versionId: VERSION_ID },
      headers: { Origin: "https://otro-sitio.example" },
    });
    expect(response.status()).toBe(403);
    expect(await response.json()).toEqual({ error: "forbidden_origin" });
  });

  test("acceptance: un cuerpo que no es JSON responde 415", async ({ request }) => {
    const response = await request.post("/api/terms/acceptance", {
      data: JSON.stringify({ versionId: VERSION_ID }),
      headers: { "Content-Type": "text/plain" },
    });
    expect(response.status()).toBe(415);
  });

  test("acceptance: un body inválido o demasiado grande responde 400", async ({ request }) => {
    for (const data of [{}, { versionId: "no-uuid" }, { versionId: 1 }, "[]", "{roto", { versionId: VERSION_ID, relleno: "x".repeat(17_000) }]) {
      const response = await request.post("/api/terms/acceptance", {
        data: typeof data === "string" ? data : JSON.stringify(data),
        headers: { "Content-Type": "application/json" },
      });
      expect(response.status(), JSON.stringify(data).slice(0, 40)).toBe(400);
      expect(await response.json()).toEqual({ error: "invalid_request" });
    }
  });

  test("acceptance: con body válido y sin sesión responde 401", async ({ request }) => {
    const response = await request.post("/api/terms/acceptance", { data: { versionId: VERSION_ID } });
    expect(response.status()).toBe(401);
  });
});
