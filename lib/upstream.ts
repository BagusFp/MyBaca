import { imageProxyPath, isFixtureMode } from "./security";
import { fixtureCatalog, fixtureChapter, fixtureDetail } from "./fixture";
import type { CatalogResponse, ChapterData, ComicDetail, ComicItem } from "./types";
import { formatChapter, parseChapterNumber } from "./validation";

const BASE = (process.env.SANKA_BASE_URL || "https://www.sankavollerei.web.id/comic/bacakomik").replace(/\/$/, "");

export class UpstreamError extends Error {
  status: number;
  constructor(message: string, status = 502) {
    super(message);
    this.status = status;
  }
}

async function fetchJson(path: string, revalidate: number): Promise<Record<string, unknown>> {
  let res: Response;
  try {
    res = await fetch(`${BASE}${path}`, {
      headers: { accept: "application/json", "user-agent": "MyBaca/1.0 (personal reader)" },
      signal: AbortSignal.timeout(9000),
      next: { revalidate },
    });
  } catch {
    throw new UpstreamError("Sumber data tidak bisa dihubungi. Coba lagi sebentar.");
  }
  if (res.status === 403) {
    throw new UpstreamError("Sumber data menolak permintaan dari server ini (403). Ini masalah yang sama seperti MyAnimeGW di Vercel.", 502);
  }
  if (res.status === 429) throw new UpstreamError("Sumber data sedang membatasi permintaan. Tunggu sebentar lalu coba lagi.", 429);
  if (!res.ok) throw new UpstreamError(`Sumber data bermasalah (${res.status}).`, 502);
  const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  if (!data || data.success === false) throw new UpstreamError("Sumber data mengembalikan respons kosong.", 502);
  return data;
}

function str(v: unknown): string | null {
  return typeof v === "string" && v.trim() ? v.trim() : null;
}

function titleCaseType(v: string | null): string | null {
  if (!v) return null;
  const lower = v.toLowerCase();
  if (lower === "manhwa") return "Manhwa";
  if (lower === "manhua") return "Manhua";
  if (lower === "manga") return "Manga";
  return v;
}

function normalizeItem(raw: Record<string, unknown>): ComicItem | null {
  const title = str(raw.title);
  const slug = str(raw.slug);
  if (!title || !slug || !/^[a-z0-9-]+$/.test(slug)) return null;
  const chapterRaw = str(raw.chapter);
  const numMatch = chapterRaw?.match(/(\d+(?:\.\d+)?)/);
  const chapterNumber = numMatch ? Number(numMatch[1]) : null;
  const genresRaw = Array.isArray(raw.genres) ? raw.genres : [];
  const genres = genresRaw
    .map((g) => (typeof g === "string" ? g : str((g as Record<string, unknown>)?.title)))
    .filter((g): g is string => Boolean(g));
  return {
    title,
    slug,
    cover: imageProxyPath(str(raw.cover) ?? str(raw.image) ?? str(raw.thumbnail)),
    chapter: chapterNumber !== null ? formatChapter(chapterNumber) : chapterRaw,
    chapterNumber,
    date: str(raw.date) ?? str(raw.updatedAt) ?? str(raw.update),
    type: titleCaseType(str(raw.type)),
    rating: str(raw.rating),
    genres,
  };
}

function normalizeList(data: Record<string, unknown>, page: number): CatalogResponse {
  const list = (data.komikList ?? data.data ?? data.results ?? []) as unknown;
  const items = Array.isArray(list)
    ? list.map((x) => normalizeItem(x as Record<string, unknown>)).filter((x): x is ComicItem => Boolean(x))
    : [];
  return { items, hasNextPage: data.hasNextPage === true, page };
}

export type CatalogKind = "latest" | "populer" | "recomen" | "genre" | "type" | "search";

export async function getCatalog(kind: CatalogKind, value: string, page: number): Promise<CatalogResponse> {
  if (isFixtureMode()) return fixtureCatalog(kind, value);
  const pageQs = page > 1 ? `?page=${page}` : "";
  switch (kind) {
    case "latest":
      return normalizeList(await fetchJson(`/latest${pageQs}`, 300), page);
    case "populer":
      return normalizeList(await fetchJson(`/populer${pageQs}`, 3600), page);
    case "recomen":
      return normalizeList(await fetchJson(`/recomen`, 3600), page);
    case "genre":
      return normalizeList(await fetchJson(`/genre/${encodeURIComponent(value)}${pageQs}`, 1800), page);
    case "type":
      return normalizeList(await fetchJson(`/only/${encodeURIComponent(value)}${pageQs}`, 1800), page);
    case "search":
      return normalizeList(await fetchJson(`/search/${encodeURIComponent(value)}`, 900), page);
  }
}

export async function getDetail(slug: string): Promise<ComicDetail> {
  if (isFixtureMode()) {
    const d = fixtureDetail(slug);
    if (!d) throw new UpstreamError("Komik tidak ditemukan.", 404);
    return d;
  }
  const data = await fetchJson(`/detail/${encodeURIComponent(slug)}`, 1800);
  const detail = (data.detail ?? data.data ?? {}) as Record<string, unknown>;
  const title = str(detail.title);
  if (!title) throw new UpstreamError("Detail komik kosong dari sumber data.", 502);
  const genresRaw = Array.isArray(detail.genres) ? detail.genres : [];
  const genres = genresRaw
    .map((g) => (typeof g === "string" ? g : str((g as Record<string, unknown>)?.title)))
    .filter((g): g is string => Boolean(g));
  const chaptersRaw = Array.isArray(detail.chapters) ? detail.chapters : [];
  const chapters = chaptersRaw
    .map((c) => {
      const raw = c as Record<string, unknown>;
      const slugRaw = str(raw.slug) ?? "";
      const chapterSlug = slugRaw.replace(/\/$/, "").split("/").pop() ?? "";
      if (!/^[a-z0-9-]+$/.test(chapterSlug)) return null;
      const number = parseChapterNumber(chapterSlug);
      return {
        number,
        label: str(raw.title) || formatChapter(number),
        chapterSlug,
        date: str(raw.date),
      };
    })
    .filter((c): c is NonNullable<typeof c> => Boolean(c));
  return {
    title,
    slug,
    cover: imageProxyPath(str(detail.cover) ?? str(detail.image)),
    rating: str(detail.rating),
    status: str(detail.status),
    type: titleCaseType(str(detail.type)),
    author: str(detail.author),
    release: str(detail.release),
    synopsis: str(detail.synopsis),
    genres,
    chapters,
  };
}

export async function getChapter(slug: string, chapterSlug: string): Promise<ChapterData> {
  if (isFixtureMode()) return fixtureChapter(slug, chapterSlug);
  const data = await fetchJson(`/chapter/${encodeURIComponent(chapterSlug)}`, 86400);
  const imagesRaw = Array.isArray(data.images) ? data.images : [];
  const images = imagesRaw
    .map((u) => (typeof u === "string" ? imageProxyPath(u) : null))
    .filter((u): u is string => Boolean(u));
  if (images.length === 0) throw new UpstreamError("Gambar chapter kosong dari sumber data.", 502);
  return {
    title: str(data.title) ?? formatChapter(parseChapterNumber(chapterSlug)),
    slug,
    chapterSlug,
    number: parseChapterNumber(chapterSlug),
    images,
  };
}
