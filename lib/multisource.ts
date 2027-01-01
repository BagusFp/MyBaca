import type { ComicItem, SourceId } from "./types";

export const SOURCE_LABEL: Record<SourceId, string> = {
  bacakomik: "BacaKomik",
  kiryuu: "Kiryuu",
  komikstation: "Komikstation",
  komiku: "Komiku",
};

export function normalizeTitle(title: string): string {
  return title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\bbahasa indonesia\b/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

export interface ChapterStats {
  highest: number;
  unique: number;
  latestImages: number;
}

/** Chapter unik dihitung dari nomor ternormalisasi, jadi chapter terpecah
 *  dan duplikat tidak menggelembungkan hitungan. */
export function chapterStats(numbers: (number | null)[], latestImages = 0): ChapterStats {
  const valid = numbers.filter((n): n is number => n !== null && Number.isFinite(n) && n >= 0);
  return {
    highest: valid.length ? Math.max(...valid) : -1,
    unique: new Set(valid.map((n) => Math.round(n * 1000))).size,
    latestImages,
  };
}

export interface RankedCandidate<T> {
  value: T;
  source: SourceId;
  stats: ChapterStats;
}

/** Terbanyak chapter: nomor tertinggi, lalu chapter unik, lalu chapter
 *  terbaru terbukti bergambar. Seri dimenangkan BacaKomik. */
export function rankCandidates<T>(candidates: RankedCandidate<T>[]): RankedCandidate<T>[] {
  const priority: Record<SourceId, number> = { bacakomik: 0, kiryuu: 1, komikstation: 2, komiku: 3 };
  return [...candidates].sort((a, b) => {
    if (b.stats.highest !== a.stats.highest) return b.stats.highest - a.stats.highest;
    if (b.stats.unique !== a.stats.unique) return b.stats.unique - a.stats.unique;
    const aImg = a.stats.latestImages > 0 ? 1 : 0;
    const bImg = b.stats.latestImages > 0 ? 1 : 0;
    if (bImg !== aImg) return bImg - aImg;
    return priority[a.source] - priority[b.source];
  });
}

/** URL gambar yang sebenarnya logo situs sumber, bukan cover judul.
 *  Detail Kiryuu misalnya mengembalikan logo Kiryuu sebagai imageSrc. */
export function isLogoCoverUrl(url: string | null | undefined): boolean {
  return Boolean(url && /logo[-_]/i.test(url));
}

export function dedupeItems(items: ComicItem[]): ComicItem[] {
  const groups = new Map<string, ComicItem[]>();
  for (const item of items) {
    const key = normalizeTitle(item.title);
    const list = groups.get(key) ?? [];
    list.push(item);
    groups.set(key, list);
  }
  const out: ComicItem[] = [];
  for (const list of groups.values()) {
    const ranked = rankCandidates(
      list.map((item) => ({
        value: item,
        source: item.source ?? "bacakomik",
        stats: {
          ...chapterStats([item.chapterNumber], item.latestImages ?? 0),
          unique: item.uniqueChapters ?? 1,
        },
      })),
    );
    const winner = { ...ranked[0].value };
    // Sumber terpilih bisa tidak punya cover, ambil dari sumber lain
    // judul yang sama sebelum menyerah ke placeholder.
    if (!winner.cover) winner.cover = ranked.find((r) => r.value.cover)?.value.cover ?? null;
    const seenSource = new Set<string>();
    winner.sources = ranked
      .filter((r) => {
        const key = `${r.source}:${r.value.slug}`;
        if (seenSource.has(key)) return false;
        seenSource.add(key);
        return true;
      })
      .map((r) => ({
      source: r.source,
      slug: r.value.slug,
      latest: r.stats.highest >= 0 ? r.stats.highest : null,
      unique: r.value.uniqueChapters ?? null,
    }));
    out.push(winner);
  }
  return out;
}
