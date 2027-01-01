import { NextResponse } from "next/server";
import { getCatalog, UpstreamError, type CatalogKind } from "@/lib/upstream";
import { cleanQuery, isValidGenre, isValidType, parsePage } from "@/lib/validation";
import { rateLimited } from "@/lib/ratelimit";
import { parseHiddenParam } from "@/lib/genres";

const KINDS = new Set(["latest", "populer", "recomen", "genre", "type", "search"]);

export async function GET(req: Request) {
  if (rateLimited(req, "catalog", 120)) return NextResponse.json({ error: "Terlalu banyak permintaan." }, { status: 429 });
  const url = new URL(req.url);
  const kind = url.searchParams.get("kind") ?? "latest";
  const value = url.searchParams.get("value") ?? "";
  const page = parsePage(url.searchParams.get("page"));
  if (!KINDS.has(kind) || page === null) {
    return NextResponse.json({ error: "Parameter tidak valid." }, { status: 400 });
  }
  if (kind === "genre" && !isValidGenre(value)) {
    return NextResponse.json({ error: "Genre tidak dikenal." }, { status: 400 });
  }
  if (kind === "type" && !isValidType(value)) {
    return NextResponse.json({ error: "Tipe tidak dikenal." }, { status: 400 });
  }
  const typeFilter = url.searchParams.get("type");
  if (typeFilter !== null && (kind !== "genre" || !isValidType(typeFilter))) {
    return NextResponse.json({ error: "Tipe tidak dikenal." }, { status: 400 });
  }
  let cleanValue = value;
  if (kind === "search") {
    const q = cleanQuery(value);
    if (!q) return NextResponse.json({ error: "Kata pencarian tidak valid." }, { status: 400 });
    cleanValue = q;
  }
  try {
    const stage = url.searchParams.get("stage") === "primary" ? "primary" : "full";
    const hidden = parseHiddenParam(url.searchParams.get("hide"));
    const data = await getCatalog(kind as CatalogKind, cleanValue, page, stage, hidden, typeFilter);
    return NextResponse.json(data, {
      headers: { "Cache-Control": "private, max-age=60, stale-while-revalidate=600" },
    });
  } catch (e) {
    const status = e instanceof UpstreamError ? e.status : 502;
    return NextResponse.json({ error: e instanceof Error ? e.message : "Gagal memuat katalog." }, { status });
  }
}
