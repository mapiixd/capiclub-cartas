import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { readBody, verifyOrigin } from "@/server/http";

afterEach(() => vi.unstubAllEnvs());
describe("validación de solicitudes de administración", () => {
  it("acepta el origen local del navegador aunque Next use otro nombre interno", () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("APP_URL", "");
    const req = new NextRequest("http://localhost:3100/api/admin", {
      headers: { host: "127.0.0.1:3100", origin: "http://127.0.0.1:3100" },
    });
    expect(() => verifyOrigin(req)).not.toThrow();
  });
  it("rechaza otros orígenes y solicitudes sin origen", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("APP_URL", "https://cartas.example.test");
    for (const origin of ["https://otro.example.test", ""]) {
      expect(() =>
        verifyOrigin(
          new NextRequest("https://cartas.example.test/api/admin", {
            headers: { host: "cartas.example.test", origin },
          }),
        ),
      ).toThrow("no proviene");
    }
  });
  it("exige APP_URL en producción", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("APP_URL", "");
    expect(() =>
      verifyOrigin(new NextRequest("https://cartas.example.test/api/admin")),
    ).toThrow("origen público");
  });
  it("rechaza JSON inválido, valores nulos y payloads demasiado grandes", async () => {
    for (const body of ["null", "[]", "{malformado"]) {
      await expect(
        readBody(
          new NextRequest("http://localhost/api/admin", {
            method: "POST",
            body,
          }),
        ),
      ).rejects.toThrow("datos válidos");
    }
    await expect(
      readBody(
        new NextRequest("http://localhost/api/admin", {
          method: "POST",
          body: "x".repeat(100001),
        }),
      ),
    ).rejects.toThrow("demasiado grande");
  });
});
