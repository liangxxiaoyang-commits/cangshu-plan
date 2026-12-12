/**
 * 单用户会话签名（Edge / Node 通用，仅使用 Web Crypto）。
 *
 * Cookie 值 = HMAC-SHA256(APP_ACCESS_PIN, SESSION_MESSAGE) 的十六进制。
 * PIN 修改后，旧会话自动失效。
 */
export const SESSION_COOKIE = "cangshu_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 天

const SESSION_MESSAGE = "cangshu-session-v1";
const encoder = new TextEncoder();
const HEX_PATTERN = /^[0-9a-f]{64}$/i;

function toHex(bytes: Uint8Array): string {
  let result = "";
  for (const byte of bytes) {
    result += byte.toString(16).padStart(2, "0");
  }
  return result;
}

function fromHex(value: string): Uint8Array<ArrayBuffer> | null {
  if (!HEX_PATTERN.test(value)) return null;
  const bytes = new Uint8Array(new ArrayBuffer(value.length / 2));
  for (let index = 0; index < bytes.length; index += 1) {
    bytes[index] = Number.parseInt(
      value.slice(index * 2, index * 2 + 2),
      16,
    );
  }
  return bytes;
}

async function importHmacKey(pin: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(pin),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

export async function signSession(pin: string): Promise<string> {
  if (!pin || pin.length < 6) {
    throw new Error("APP_ACCESS_PIN 至少需要 6 位");
  }
  const key = await importHmacKey(pin);
  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(SESSION_MESSAGE),
  );
  return toHex(new Uint8Array(signature));
}

export async function verifySession(
  pin: string,
  token: string | null | undefined,
): Promise<boolean> {
  if (!pin || pin.length < 6 || !token) return false;

  const signature = fromHex(token);
  if (!signature) return false;

  try {
    const key = await importHmacKey(pin);
    return await crypto.subtle.verify(
      "HMAC",
      key,
      signature,
      encoder.encode(SESSION_MESSAGE),
    );
  } catch {
    return false;
  }
}
