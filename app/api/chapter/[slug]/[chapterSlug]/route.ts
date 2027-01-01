import { NextResponse } from "next/server";
import { getChapter, UpstreamError } from "@/lib/upstream";
import { isChapterOfComic, isValidChapterSlug } from "@/lib/validation";
import type { SourceId } from "@/lib/types";
import { rateLimited } from "@/lib/ratelimit";

export async function GET(req: Request, ctx: { params: Promise<{ slug: string; chapterSlug: string }> }) {
  if (rateLimited(req, "chapter", 120)) return NextResponse.json({ error: "Terlalu banyak permintaan." }, { status: 429 });
  const { slug, chapterSlug } = await ctx.params;
  const sourceParam = new URL(req.url).searchParams.get("source");
  const source = (["bacakomik", "kiryuu", "komikstation", "komiku"].includes(sourceParam ?? "")
    ? sourceParam
    : "bacakomik") as SourceId;
  const valid =
    source === "bacakomik"
      ? isChapterOfComic(slug, chapterSlug)
      : isValidChapterSlug(chapterSlug) && chapterSlug.startsWith(`${slug}-chapter-`);
  if (!valid) {
    return NextResponse.json({ error: "Chapter tidak valid." }, { status: 400 });
  }
  try {
    const data = await getChapter(slug, chapterSlug, source);
    return NextResponse.json(data, {
      headers: { "Cache-Control": "private, max-age=3600, stale-while-revalidate=86400" },
    });
  } catch (e) {
    const status = e instanceof UpstreamError ? e.status : 502;
    return NextResponse.json({ error: e instanceof Error ? e.message : "Gagal memuat chapter." }, { status });
  }
}
