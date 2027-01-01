import { createHmac, timingSafeEqual } from "node:crypto";

export function isFixtureMode(): boolean {
  return process.env.MYBACA_FIXTURE === "1";
}

export function imageSecret(): string | null {
  const s = process.env.MYBACA_IMAGE_SECRET || process.env.MYBACA_SESSION_SECRET;
  return s && s.length >= 24 ? s : null;
}

function hmac(secret: string, data: string): string {
  return createHmac("sha256", secret).update(data).digest("hex");
}

function safeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  try {
    return timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
  } catch {
    return false;
  }
}

/* ---------- Signed image tokens (anti-SSRF) ---------- */

const IMAGE_TOKEN_TTL = 7 * 24 * 3600;

function b64urlEncode(s: string): string {
  return Buffer.from(s, "utf8").toString("base64url");
}
function b64urlDecode(s: string): string {
  return Buffer.from(s, "base64url").toString("utf8");
}

/**
 * Only the server signs image URLs, and only URLs that came from the upstream
 * API response. Clients never supply a raw URL to the proxy.
 */
export function signImageUrl(url: string, now = Date.now()): string | null {
  const secret = imageSecret() ?? (isFixtureMode() ? "fixture-image-secret-not-for-production" : null);
  if (!secret) return null;
  if (!isSafeImageUrl(url)) return null;
  const exp = Math.floor(now / 1000) + IMAGE_TOKEN_TTL;
  const payload = `${b64urlEncode(url)}.${exp}`;
  return `${payload}.${hmac(secret, `img.${payload}`)}`;
}

export function imageProxyPath(url: string | null | undefined): string | null {
  if (!url) return null;
  const token = signImageUrl(url);
  return token ? `/api/image?t=${encodeURIComponent(token)}` : null;
}

export function verifyImageToken(token: string | null, now = Date.now()): string | null {
  const secret = imageSecret() ?? (isFixtureMode() ? "fixture-image-secret-not-for-production" : null);
  if (!secret || !token) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const exp = Number(parts[1]);
  if (!Number.isFinite(exp) || exp < Math.floor(now / 1000)) return null;
  const payload = `${parts[0]}.${parts[1]}`;
  if (!safeEqualHex(hmac(secret, `img.${payload}`), parts[2])) return null;
  let url: string;
  try {
    url = b64urlDecode(parts[0]);
  } catch {
    return null;
  }
  return isSafeImageUrl(url) ? url : null;
}

const PRIVATE_IPV4 = [
  /^0\./, /^10\./, /^127\./, /^169\.254\./, /^172\.(1[6-9]|2\d|3[01])\./,
  /^192\.168\./, /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./,
  /^22[4-9]\./, /^23\d\./, /^24\d\./, /^25[0-5]\./,
];

export function isPrivateHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) return true;
  if (host === "::1" || host.startsWith("fe80:") || host.startsWith("fc") || host.startsWith("fd")) return true;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) return PRIVATE_IPV4.some((re) => re.test(host));
  // Decimal / hex IP encodings
  if (/^\d+$/.test(host) || /^0x[0-9a-f]+$/i.test(host)) return true;
  return false;
}

export function isSafeImageUrl(raw: string): boolean {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return false;
  }
  if (u.protocol !== "https:") return false;
  if (u.username || u.password) return false;
  if (u.port && u.port !== "443") return false;
  if (isPrivateHost(u.hostname)) return false;
  if (!u.hostname.includes(".")) return false;
  return true;
}
