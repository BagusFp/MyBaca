import { lookup } from "node:dns/promises";
import { isFixtureMode, isPrivateHost, isSafeImageUrl, verifyImageToken } from "@/lib/security";
import { rateLimited } from "@/lib/ratelimit";

const MAX_BYTES = 12 * 1024 * 1024;
const ALLOWED_TYPES = new Set([
  "image/jpeg", "image/png", "image/webp", "image/avif", "image/gif", "image/svg+xml",
]);

async function hostResolvesPublic(hostname: string): Promise<boolean> {
  if (isPrivateHost(hostname)) return false;
  try {
    const records = await lookup(hostname, { all: true, verbatim: true });
    return records.length > 0 && records.every((r) => !isPrivateHost(r.address));
  } catch {
    return false;
  }
}

function fixtureSvg(name: string): Response {
  const label = name.replace(/[^a-z0-9-]/gi, " ").slice(0, 60);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1200"><rect width="100%" height="100%" fill="#241b3a"/><text x="40" y="120" fill="#fff" font-size="42" font-family="sans-serif">${label}</text></svg>`;
  return new Response(svg, {
    headers: {
      "Content-Type": "image/svg+xml",
      "Cache-Control": "private, max-age=86400, immutable",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}

export async function GET(req: Request) {
  if (rateLimited(req, "image", 600)) return new Response("Terlalu banyak permintaan.", { status: 429 });
  const token = new URL(req.url).searchParams.get("t");
  const target = verifyImageToken(token);
  if (!target) return new Response("Token gambar tidak valid.", { status: 403 });

  const url = new URL(target);
  if (isFixtureMode() && url.hostname === "fixture.mybaca.test") {
    return fixtureSvg(url.pathname);
  }
  if (!isSafeImageUrl(target) || !(await hostResolvesPublic(url.hostname))) {
    return new Response("Host gambar ditolak.", { status: 403 });
  }

  let current = target;
  for (let hop = 0; hop < 4; hop++) {
    let res: Response;
    try {
      res = await fetch(current, {
        redirect: "manual",
        signal: AbortSignal.timeout(12000),
        headers: { accept: "image/avif,image/webp,image/png,image/jpeg,*/*;q=0.8" },
        next: { revalidate: 86400 },
      });
    } catch {
      return new Response("Gambar tidak bisa diambil.", { status: 502 });
    }
    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get("location");
      if (!location) return new Response("Redirect gambar tidak valid.", { status: 502 });
      const next = new URL(location, current).toString();
      if (!isSafeImageUrl(next) || !(await hostResolvesPublic(new URL(next).hostname))) {
        return new Response("Redirect gambar ditolak.", { status: 403 });
      }
      current = next;
      continue;
    }
    if (!res.ok || !res.body) return new Response("Gambar tidak ditemukan.", { status: 502 });
    const headerType = (res.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    const length = Number(res.headers.get("content-length") || 0);
    if (length > MAX_BYTES) return new Response("Gambar terlalu besar.", { status: 413 });

    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_BYTES) {
        await reader.cancel();
        return new Response("Gambar terlalu besar.", { status: 413 });
      }
      chunks.push(value);
    }
    const body = new Uint8Array(total);
    let offset = 0;
    for (const c of chunks) {
      body.set(c, offset);
      offset += c.byteLength;
    }
    // Sebagian CDN gambar (misalnya cdn.uqni.net dari Kiryuu) mengirim
    // application/octet-stream untuk JPEG asli. Kenali dari magic bytes,
    // jangan percaya ekstensi atau header saja.
    const type = ALLOWED_TYPES.has(headerType) ? headerType : sniffImageType(body);
    if (!type) return new Response("Tipe file bukan gambar.", { status: 415 });
    return new Response(body, {
      headers: {
        "Content-Type": type,
        "Cache-Control": "private, max-age=604800, immutable",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; sandbox",
      },
    });
  }
  return new Response("Terlalu banyak redirect gambar.", { status: 502 });
}

function sniffImageType(body: Uint8Array): string | null {
  if (body.length >= 3 && body[0] === 0xff && body[1] === 0xd8 && body[2] === 0xff) return "image/jpeg";
  if (body.length >= 8 && body[0] === 0x89 && body[1] === 0x50 && body[2] === 0x4e && body[3] === 0x47) return "image/png";
  if (body.length >= 6 && body[0] === 0x47 && body[1] === 0x49 && body[2] === 0x46) return "image/gif";
  const ascii = (from: number, to: number) => String.fromCharCode(...body.slice(from, to));
  if (body.length >= 12 && ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  if (body.length >= 12 && ascii(4, 8) === "ftyp" && ["avif", "avis"].includes(ascii(8, 12))) return "image/avif";
  return null;
}
