import { describe, expect, it } from "vitest";

import { signSession, verifySession } from "./session";

describe("session", () => {
  const pin = "275002";

  it("signs and verifies a session token", async () => {
    const token = await signSession(pin);
    expect(token).toMatch(/^[0-9a-f]{64}$/);
    await expect(verifySession(pin, token)).resolves.toBe(true);
  });

  it("rejects a different PIN or a tampered token", async () => {
    const token = await signSession(pin);
    await expect(verifySession("123456", token)).resolves.toBe(false);
    await expect(
      verifySession(pin, `${token.slice(0, -1)}0`),
    ).resolves.toBe(false);
    await expect(verifySession(pin, "not-hex")).resolves.toBe(false);
  });

  it("rejects missing tokens and short PINs", async () => {
    await expect(verifySession(pin, null)).resolves.toBe(false);
    await expect(verifySession(pin, undefined)).resolves.toBe(false);
    await expect(verifySession("123", await signSession(pin))).resolves.toBe(
      false,
    );
    await expect(signSession("123")).rejects.toThrow();
  });
});
