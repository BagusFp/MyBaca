import { NextResponse } from "next/server";
import { getDetail, UpstreamError } from "@/lib/upstream";
import { isValidSlug } from "@/lib/validation";
import type { SourceId } from "@/lib/types";
import { rateLimited } from "@/lib/ratelimit";

export async function GET(req: Request, ctx: { params: Promise<{ slug: string }> }) {
  if (rateLimited(req, "detail", 120)) return NextResponse.json({ error: "Terlalu banyak permintaan." }, { status: 429 });
  const { slug } = await ctx.params;
  if (!isValidSlug(slug)) return NextResponse.json({ error: "Slug tidak valid." }, { status: 400 });
  try {
    const sourceParam = new URL(req.url).searchParams.get("source");
    const source = (["bacakomik", "kiryuu", "komikstation", "komiku"].includes(sourceParam ?? "")
      ? sourceParam
      : undefined) as SourceId | undefined;
    const data = await getDetail(slug, source);
    return NextResponse.json(data, {
      headers: { "Cache-Control": "private, max-age=300, stale-while-revalidate=3600" },
    });
  } catch (e) {
    const status = e instanceof UpstreamError ? e.status : 502;
    return NextResponse.json({ error: e instanceof Error ? e.message : "Gagal memuat detail." }, { status });
  }
}
