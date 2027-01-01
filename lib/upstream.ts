import { imageProxyPath, isFixtureMode } from "./security";
import { fixtureCatalog, fixtureChapter, fixtureDetail } from "./fixture";
import type { CatalogResponse, ChapterData, ComicDetail, ComicItem, SourceId, SourceOption } from "./types";
import { chapterStats, dedupeItems, isLogoCoverUrl, normalizeTitle, rankCandidates } from "./multisource";
import { formatChapter, parseChapterNumber } from "./validation";
import { canonicalGenres, filterByGenre } from "./genres";

const BASE = (process.env.SANKA_BASE_URL || "https://www.sankavollerei.web.id/comic/bacakomik").replace(/\/$/, "");
const SANKA = BASE.replace(/\/bacakomik$/, "");

export class UpstreamError extends Error {
  status: number;
  constructor(message: string, status = 502) {
    super(message);
    this.status = status;
  }
}

async function fetchJson(path: string, revalidate: number, base: string = BASE): Promise<Record<string, unknown>> {
  let res: Response;
  try {
    res = await fetch(`${base}${path}`, {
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

function coverPath(url: string | null): string | null {
  return isLogoCoverUrl(url) ? null : imageProxyPath(url);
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

function normalizeItem(raw: Record<string, unknown>, source: SourceId = "bacakomik"): ComicItem | null {
  const title = str(raw.title);
  const slug = str(raw.slug);
  if (!title || !slug || !/^[a-z0-9-]+$/.test(slug)) return null;
  const chapterRaw = str(raw.chapter);
  const numMatch = chapterRaw?.match(/(\d+(?:\.\d+)?)/);
  const chapterNumber = numMatch ? Number(numMatch[1]) : null;
  const genresRaw = Array.isArray(raw.genres) ? raw.genres : [];
  const fromArray = genresRaw
    .map((g) => (typeof g === "string" ? g : str((g as Record<string, unknown>)?.title) ?? str((g as Record<string, unknown>)?.name)))
    .filter((g): g is string => Boolean(g));
  // Rekomendasi BacaKomik mengirim genre sebagai satu string koma.
  const fromString = typeof raw.genre === "string" ? raw.genre.split(",").map((g) => g.trim()).filter(Boolean) : [];
  const genres = canonicalGenres([...fromArray, ...fromString]);
  return {
    title,
    slug,
    cover: coverPath(str(raw.cover) ?? str(raw.image) ?? str(raw.thumbnail)),
    chapter: chapterNumber !== null ? formatChapter(chapterNumber) : chapterRaw,
    chapterNumber,
    date: str(raw.date) ?? str(raw.updatedAt) ?? str(raw.update),
    type: titleCaseType(str(raw.type)),
    rating: str(raw.rating),
    genres,
    source,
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

export async function getCatalog(
  kind: CatalogKind,
  value: string,
  page: number,
  stage: "primary" | "full" = "full",
  hidden: ReadonlySet<string> = new Set(),
): Promise<CatalogResponse> {
  if (kind === "genre" && hidden.has(value)) return { items: [], hasNextPage: false, page };
  if (isFixtureMode()) {
    const data = fixtureCatalog(kind, value);
    return { ...data, items: filterByGenre(data.items, hidden) };
  }
  const pageQs = page > 1 ? `?page=${page}` : "";
  let data: CatalogResponse;
  switch (kind) {
    case "latest":
      data = normalizeList(await fetchJson(`/latest${pageQs}`, 300), page);
      break;
    case "populer":
      data = normalizeList(await fetchJson(`/populer${pageQs}`, 3600), page);
      break;
    case "recomen":
      data = normalizeList(await fetchJson(`/recomen`, 3600), page);
      break;
    case "genre":
      data = normalizeList(await fetchJson(`/genre/${encodeURIComponent(value)}${pageQs}`, 1800), page);
      break;
    case "type":
      data = normalizeList(await fetchJson(`/only/${encodeURIComponent(value)}${pageQs}`, 1800), page);
      break;
    case "search": {
      const primary = normalizeList(await fetchJson(`/search/${encodeURIComponent(value)}`, 900), page);
      data = stage === "primary" ? primary : await mergedSearch(value, primary, hidden);
      break;
    }
  }
  return applyHiddenGenres(data, hidden);
}

/** Item katalog BacaKomik kebanyakan tidak membawa label genre, jadi selain
 *  memfilter label yang ada, server membangun daftar pengecualian slug dari
 *  halaman pertama tiap genre yang dimatikan. Respons genre itu di-cache
 *  upstream 30 menit, jadi bukan request baru tiap membuka Home. */
async function applyHiddenGenres(data: CatalogResponse, hidden: ReadonlySet<string>): Promise<CatalogResponse> {
  if (!hidden.size) return data;
  let items = filterByGenre(data.items, hidden);
  const unknown = items.filter((i) => !i.genres.length && (i.source ?? "bacakomik") === "bacakomik");
  if (unknown.length) {
    const settled = await Promise.allSettled(
      [...hidden].map((slug) => fetchJson(`/genre/${encodeURIComponent(slug)}`, 1800)),
    );
    const excluded = new Set<string>();
    for (const result of settled) {
      if (result.status !== "fulfilled") continue;
      for (const item of normalizeList(result.value, 1).items) excluded.add(item.slug);
    }
    if (excluded.size) items = items.filter((i) => !excluded.has(i.slug));
  }
  return { ...data, items };
}

async function getDetailBaca(slug: string): Promise<ComicDetail> {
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
  const genres = canonicalGenres(
    genresRaw
      .map((g) => (typeof g === "string" ? g : str((g as Record<string, unknown>)?.title)))
      .filter((g): g is string => Boolean(g)),
  );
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
    cover: coverPath(str(detail.cover) ?? str(detail.image)),
    rating: str(detail.rating),
    status: str(detail.status),
    type: titleCaseType(str(detail.type)),
    author: str(detail.author),
    release: str(detail.release),
    synopsis: str(detail.synopsis),
    genres,
    chapters,
    source: "bacakomik",
  };
}

async function getChapterBaca(slug: string, chapterSlug: string): Promise<ChapterData> {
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
    source: "bacakomik",
  };
}

/* ---------- Sumber cadangan ---------- */

function cleanTitle(v: string | null): string | null {
  if (!v) return null;
  return v.replace(/\s*bahasa indonesia\s*$/i, "").trim() || null;
}

function parseChapterTitle(title: string | null, slug: string): number | null {
  const fromSlug = parseChapterNumber(slug);
  if (fromSlug !== null) return fromSlug;
  const m = title?.match(/chapter\s*(\d+(?:\.\d+)?)/i);
  return m ? Number(m[1]) : null;
}

function sortChapters<T extends { number: number | null }>(chapters: T[]): T[] {
  const seen = new Set<string>();
  return chapters
    .filter((c) => {
      const key = c.number === null ? Math.random().toString() : String(Math.round(c.number * 1000));
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => (b.number ?? -1) - (a.number ?? -1));
}

async function kiryuuSearch(query: string): Promise<ComicItem[]> {
  const data = await fetchJson(`/kiryuu/search/${encodeURIComponent(query)}`, 900, SANKA);
  const list = Array.isArray(data.seriesList) ? data.seriesList : [];
  return list
    .map((x) => {
      const raw = x as Record<string, unknown>;
      const item = normalizeItem(
        { title: cleanTitle(str(raw.title)), slug: raw.slug, cover: raw.image, type: raw.type, rating: raw.rating },
        "kiryuu",
      );
      return item;
    })
    .filter((x): x is ComicItem => Boolean(x));
}

async function softkomikDiscovery(query: string): Promise<{ title: string; slug: string }[]> {
  // Softkomik via Sanka: search dan daftar chapter hidup, tetapi gambar
  // chapter selalu 0. Dipakai hanya untuk menemukan judul, bukan membaca.
  const data = await fetchJson(`/softkomik/search?q=${encodeURIComponent(query)}`, 900, SANKA);
  const list = Array.isArray(data.data) ? data.data : [];
  return list
    .map((x) => {
      const raw = x as Record<string, unknown>;
      const title = cleanTitle(str(raw.title));
      const slug = str(raw.slug)?.replace(/-bahasa-indonesia$/, "") ?? null;
      return title && slug ? { title, slug } : null;
    })
    .filter((x): x is { title: string; slug: string } => Boolean(x))
    .slice(0, 5);
}

async function kiryuuDetail(slug: string): Promise<ComicDetail> {
  const data = await fetchJson(`/kiryuu/manga/${encodeURIComponent(slug)}`, 1800, SANKA);
  const title = cleanTitle(str(data.title));
  if (!title) throw new UpstreamError("Detail Kiryuu kosong.", 502);
  const chaptersRaw = Array.isArray(data.chapters) ? data.chapters : [];
  const chapters = sortChapters(
    chaptersRaw
      .map((c) => {
        const raw = c as Record<string, unknown>;
        const number = parseChapterTitle(str(raw.title), str(raw.slug) ?? "");
        if (number === null) return null;
        return {
          number,
          label: formatChapter(number),
          chapterSlug: `${slug}-chapter-${number}`,
          date: str(raw.date),
        };
      })
      .filter((c): c is NonNullable<typeof c> => Boolean(c)),
  );
  const genresRaw = Array.isArray(data.genres) ? data.genres : [];
  return {
    title, slug,
    cover: coverPath(str(data.imageSrc) ?? str(data.image) ?? str(data.cover)),
    rating: str(data.rating), status: str(data.status),
    type: titleCaseType(str(data.type)), author: str(data.author), release: null,
    synopsis: str(data.synopsis)?.slice(0, 1200) ?? null,
    genres: canonicalGenres(genresRaw.filter((g): g is string => typeof g === "string")),
    chapters, source: "kiryuu",
  };
}

async function komikstationDetail(slug: string): Promise<ComicDetail> {
  const data = await fetchJson(`/komikstation/manga/${encodeURIComponent(slug)}`, 1800, SANKA);
  const title = cleanTitle(str(data.title));
  if (!title) throw new UpstreamError("Detail Komikstation kosong.", 502);
  const chaptersRaw = Array.isArray(data.chapters) ? data.chapters : [];
  const chapters = sortChapters(
    chaptersRaw
      .map((c) => {
        const raw = c as Record<string, unknown>;
        const chapterSlug = str(raw.slug) ?? "";
        if (!/^[a-z0-9-]+$/.test(chapterSlug)) return null;
        const number = parseChapterTitle(str(raw.title), chapterSlug);
        return { number, label: formatChapter(number), chapterSlug, date: str(raw.date) };
      })
      .filter((c): c is NonNullable<typeof c> => Boolean(c)),
  );
  const genresRaw = Array.isArray(data.genres) ? data.genres : [];
  return {
    title, slug,
    cover: coverPath(str(data.imageSrc) ?? str(data.image) ?? str(data.cover)),
    rating: str(data.rating), status: str(data.status),
    type: titleCaseType(str(data.type)), author: str(data.author), release: null,
    synopsis: str(data.synopsis)?.slice(0, 1200) ?? null,
    genres: canonicalGenres(genresRaw.map((g) => str((g as Record<string, unknown>)?.name)).filter((g): g is string => Boolean(g))),
    chapters, source: "komikstation",
  };
}

async function fetchText(url: string): Promise<string> {
  let res: Response;
  try {
    res = await fetch(url, {
      headers: { accept: "text/html", "user-agent": "Mozilla/5.0 MyBaca/1.0 (personal reader)" },
      signal: AbortSignal.timeout(8000),
      next: { revalidate: 1800 },
    });
  } catch {
    throw new UpstreamError("Komiku tidak bisa dihubungi.");
  }
  if (!res.ok) throw new UpstreamError(`Komiku bermasalah (${res.status}).`, res.status === 404 ? 404 : 502);
  const text = await res.text();
  return text.slice(0, 600_000);
}

/** Scraper server-side Komiku: hanya parse HTML, script iklan mereka tidak
 *  pernah dijalankan, gambar keluar lewat proxy bertanda tangan MyBaca. */
async function komikuDetail(slug: string): Promise<ComicDetail> {
  const html = await fetchText(`https://komiku.to/manga/${encodeURIComponent(slug)}`);
  const titleMatch = html.match(/<title>Komik (.+?) - Komiku<\/title>/);
  const title = titleMatch ? titleMatch[1].trim() : null;
  if (!title) throw new UpstreamError("Detail Komiku kosong.", 502);
  const numbers = new Set<number>();
  for (const m of html.matchAll(new RegExp(`${slug}-chapter-(\\d+(?:\\.\\d+)?)`, "g"))) {
    numbers.add(Number(m[1]));
  }
  const chapters = sortChapters(
    [...numbers].map((number) => ({
      number, label: formatChapter(number), chapterSlug: `${slug}-chapter-${number}`, date: null,
    })),
  );
  const cover = html.match(/https:\/\/image\.komiku\.to\/pub\/[^"']+cover\.webp/)?.[0] ?? null;
  const genreMatch = html.match(/"genre":\[([^\]]*)\]/);
  const komikuGenres = genreMatch
    ? canonicalGenres([...genreMatch[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]))
    : [];
  return {
    title, slug, cover: coverPath(cover), rating: null, status: null,
    type: null, author: null, release: null, synopsis: null, genres: komikuGenres,
    chapters, source: "komiku",
  };
}

async function komikuChapter(slug: string, chapterSlug: string): Promise<ChapterData> {
  const html = await fetchText(`https://komiku.to/${encodeURIComponent(chapterSlug)}`);
  const urls = [...html.matchAll(/<img[^>]+src="(https:\/\/(?:img\.komiku\.to|img\.mangaku\.top)\/[^"]+)"/g)]
    .map((m) => m[1])
    .filter((u) => u.includes(`/${slug}/`) || u.includes("chapter-"));
  const images = [...new Set(urls)]
    .map((u) => imageProxyPath(u))
    .filter((u): u is string => Boolean(u));
  if (!images.length) throw new UpstreamError("Gambar chapter Komiku kosong.", 502);
  const number = parseChapterNumber(chapterSlug);
  return { title: formatChapter(number), slug, chapterSlug, number, images, source: "komiku" };
}

async function sankaChapter(source: "kiryuu" | "komikstation", slug: string, chapterSlug: string): Promise<ChapterData> {
  const data = await fetchJson(`/${source}/chapter/${encodeURIComponent(chapterSlug)}`, 86400, SANKA);
  const imagesRaw = Array.isArray(data.images) ? data.images : [];
  const images = imagesRaw
    .map((u) => (typeof u === "string" ? imageProxyPath(u) : null))
    .filter((u): u is string => Boolean(u));
  if (!images.length) throw new UpstreamError("Gambar chapter kosong dari sumber cadangan.", 502);
  const number = parseChapterNumber(chapterSlug);
  return { title: str(data.title) ?? formatChapter(number), slug, chapterSlug, number, images, source };
}

export async function detailFromSource(source: SourceId, slug: string): Promise<ComicDetail> {
  if (source === "kiryuu") return kiryuuDetail(slug);
  if (source === "komikstation") return komikstationDetail(slug);
  if (source === "komiku") return komikuDetail(slug);
  return getDetailBaca(slug);
}

export async function chapterFromSource(source: SourceId, slug: string, chapterSlug: string): Promise<ChapterData> {
  if (source === "kiryuu" || source === "komikstation") return sankaChapter(source, slug, chapterSlug);
  if (source === "komiku") return komikuChapter(slug, chapterSlug);
  return getChapterBaca(slug, chapterSlug);
}

function slugVariants(slug: string): string[] {
  return [...new Set([slug, slug.replace(/^\d+-/, "")])];
}

async function detailCandidates(slug: string): Promise<ComicDetail[]> {
  const jobs: Promise<ComicDetail>[] = [];
  for (const source of ["bacakomik", "kiryuu", "komikstation", "komiku"] as SourceId[]) {
    for (const variant of slugVariants(slug)) {
      // BacaKomik memakai slug apa adanya, sumber lain slug tanpa awalan angka.
      if (source === "bacakomik" && variant !== slug) continue;
      if (source !== "bacakomik" && variant !== slug.replace(/^\d+-/, "")) continue;
      jobs.push(detailFromSource(source, variant));
    }
  }
  const settled = await Promise.allSettled(jobs);
  return settled
    .filter((r): r is PromiseFulfilledResult<ComicDetail> => r.status === "fulfilled")
    .map((r) => r.value)
    .filter((d) => d.chapters.length > 0);
}

async function withLatestImages(detail: ComicDetail): Promise<{ detail: ComicDetail; stats: ReturnType<typeof chapterStats> }> {
  const stats = chapterStats(detail.chapters.map((c) => c.number));
  const latest = detail.chapters[0];
  if (latest && detail.source) {
    try {
      const chapter = await chapterFromSource(detail.source, detail.slug, latest.chapterSlug);
      stats.latestImages = chapter.images.length;
    } catch {
      stats.latestImages = 0;
    }
  }
  return { detail, stats };
}

function sourceOptions(ranked: { detail: ComicDetail; stats: ReturnType<typeof chapterStats> }[]): SourceOption[] {
  return ranked.map(({ detail, stats }) => ({
    source: detail.source ?? "bacakomik",
    slug: detail.slug,
    latest: stats.highest >= 0 ? stats.highest : null,
    unique: stats.unique,
  }));
}

async function enrichSearchItems(items: ComicItem[], query: string, needGenres = false): Promise<ComicItem[]> {
  const groups = new Map<string, ComicItem[]>();
  for (const item of items) {
    const key = normalizeTitle(item.title);
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  const selected = needGenres
    ? [...groups.entries()].slice(0, 12)
    : [...groups.entries()]
        .filter(([key, list]) => list.length > 1 || key === normalizeTitle(query))
        .slice(0, 3);
  await Promise.allSettled(
    selected.flatMap(([, list]) =>
      list.map(async (item) => {
        const detail = await detailFromSource(item.source ?? "bacakomik", item.slug);
        const { stats } = await withLatestImages(detail);
        item.chapterNumber = stats.highest >= 0 ? stats.highest : item.chapterNumber;
        item.chapter = formatChapter(item.chapterNumber);
        item.uniqueChapters = stats.unique;
        item.latestImages = stats.latestImages;
        item.cover = item.cover ?? detail.cover;
        item.type = item.type ?? detail.type;
        item.rating = item.rating ?? detail.rating;
        if (!item.genres.length) item.genres = detail.genres;
      }),
    ),
  );
  return items;
}

function detailToItem(detail: ComicDetail): ComicItem {
  const stats = chapterStats(detail.chapters.map((c) => c.number));
  return {
    title: detail.title, slug: detail.slug, cover: detail.cover,
    chapter: formatChapter(stats.highest >= 0 ? stats.highest : null),
    chapterNumber: stats.highest >= 0 ? stats.highest : null,
    date: detail.chapters[0]?.date ?? null, type: detail.type,
    rating: detail.rating, genres: detail.genres.slice(0, 3),
    source: detail.source, uniqueChapters: stats.unique,
  };
}

async function mergedSearch(query: string, primary: CatalogResponse, hidden: ReadonlySet<string> = new Set()): Promise<CatalogResponse> {
  const [kiryuu, discovery] = await Promise.allSettled([kiryuuSearch(query), softkomikDiscovery(query)]);
  const items = [...primary.items];
  if (kiryuu.status === "fulfilled") items.push(...kiryuu.value.slice(0, 20));
  const known = new Set(items.map((i) => normalizeTitle(i.title)));
  const guesses = new Map<string, string>();
  if (discovery.status === "fulfilled") {
    const queryTokens = normalizeTitle(query).split(" ").filter((t) => t.length > 2);
    for (const found of discovery.value) {
      const titleNorm = normalizeTitle(found.title);
      const relevant = queryTokens.every((t) => titleNorm.includes(t));
      if (relevant && !known.has(titleNorm)) guesses.set(found.slug, found.title);
    }
  }
  const querySlug = normalizeTitle(query).replace(/\s+/g, "-");
  if (querySlug) guesses.set(querySlug, query);
  const jobs: Promise<ComicDetail>[] = [];
  const guessSlugs = [...new Set([...guesses.keys()].flatMap((slug) => [slug, `the-${slug}`]))].slice(0, 4);
  for (const slug of guessSlugs) {
    jobs.push(komikstationDetail(slug), komikuDetail(slug), kiryuuDetail(slug), getDetailBaca(slug));
  }
  const settled = await Promise.allSettled(jobs);
  for (const result of settled) {
    if (result.status !== "fulfilled" || !result.value.chapters.length) continue;
    const detail = result.value;
    const matches =
      known.has(normalizeTitle(detail.title)) ||
      [...guesses.values()].some((t) => normalizeTitle(t) === normalizeTitle(detail.title)) ||
      normalizeTitle(detail.title) === normalizeTitle(query) ||
      detail.slug === querySlug ||
      detail.slug === `the-${querySlug}`;
    if (matches) items.push(detailToItem(detail));
  }
  const uniqueItems = [...new Map(items.map((i) => [`${i.source ?? "bacakomik"}:${i.slug}`, i])).values()];
  const enriched = await enrichSearchItems(uniqueItems.slice(0, 40), query, hidden.size > 0);
  return { items: dedupeItems(enriched).slice(0, 30), hasNextPage: false, page: 1 };
}

export async function getDetail(slug: string, source?: SourceId): Promise<ComicDetail> {
  if (isFixtureMode()) return getDetailBaca(slug);
  const candidates = await detailCandidates(slug);
  if (!candidates.length) throw new UpstreamError("Komik tidak ditemukan di sumber mana pun.", 404);
  const withStats = await Promise.all(candidates.map(withLatestImages));
  const ranked = rankCandidates(
    withStats.map((entry) => ({ value: entry, source: entry.detail.source ?? "bacakomik", stats: entry.stats })),
  ).map((r) => r.value);
  const options = sourceOptions(ranked);
  // Sumber yang diminta eksplisit (bookmark/progress/pindah manual) dihormati,
  // tidak loncat otomatis di tengah baca.
  const chosen = (source && ranked.find((r) => r.detail.source === source)) || ranked[0];
  let cover = chosen.detail.cover ?? ranked.find((r) => r.detail.cover)?.detail.cover ?? null;
  if (!cover) {
    // Detail Kiryuu tidak memberi cover judul, hanya logo situsnya.
    // Search Kiryuu memberi cover yang benar, ambil dari sana.
    try {
      const found = await kiryuuSearch(chosen.detail.title);
      cover = found.find((i) => normalizeTitle(i.title) === normalizeTitle(chosen.detail.title))?.cover ?? null;
    } catch { /* placeholder di client */ }
  }
  return { ...chosen.detail, cover, sources: options };
}

export async function getChapter(slug: string, chapterSlug: string, source: SourceId = "bacakomik"): Promise<ChapterData> {
  if (isFixtureMode()) return getChapterBaca(slug, chapterSlug);
  return chapterFromSource(source, slug, chapterSlug);
}
