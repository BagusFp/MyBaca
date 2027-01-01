import type { ChapterRef } from "./types";

export const CHAPTER_RANGE_SIZE = 50;

export interface ChapterRange {
  /** Indeks rentang, 0 = 1-50, 1 = 51-100, dan seterusnya. */
  index: number;
  label: string;
  min: number;
  max: number;
  chapters: ChapterRef[];
}

/** Bagi daftar chapter (urutan apa pun dari sumber) ke rentang nomor
 *  1-50, 51-100, dan seterusnya. Chapter desimal masuk rentang nomor
 *  bulatnya, misalnya 125.5 masuk 101-150. Chapter tanpa nomor masuk
 *  rentang terakhir yang ada, atau rentang 1-50 bila tidak ada nomor. */
export function chapterRanges(chapters: ChapterRef[], size = CHAPTER_RANGE_SIZE): ChapterRange[] {
  const numbered = chapters.filter((c) => c.number !== null);
  const unnumbered = chapters.filter((c) => c.number === null);
  if (!numbered.length) {
    return chapters.length
      ? [{ index: 0, label: "Semua", min: 0, max: 0, chapters: [...chapters] }]
      : [];
  }
  const maxNumber = Math.max(...numbered.map((c) => c.number as number));
  const count = Math.max(1, Math.ceil(maxNumber / size));
  const ranges: ChapterRange[] = Array.from({ length: count }, (_, i) => ({
    index: i,
    label: `${i * size + 1}-${(i + 1) * size}`,
    min: i * size + 1,
    max: (i + 1) * size,
    chapters: [],
  }));
  for (const chapter of numbered) {
    const n = chapter.number as number;
    const idx = Math.min(count - 1, Math.max(0, Math.ceil(n / size) - 1));
    ranges[idx].chapters.push(chapter);
  }
  // Urutan tampil tetap terbaru dulu di dalam rentang, sama seperti daftar lama.
  for (const range of ranges) {
    range.chapters.sort((a, b) => (b.number ?? -1) - (a.number ?? -1));
  }
  if (unnumbered.length) ranges[count - 1].chapters.push(...unnumbered);
  return ranges.filter((r) => r.chapters.length > 0);
}

export function rangeIndexForNumber(number: number | null, size = CHAPTER_RANGE_SIZE): number {
  if (number === null || !Number.isFinite(number) || number <= 0) return 0;
  return Math.max(0, Math.ceil(number / size) - 1);
}

export interface ChapterSearchResult {
  exact: ChapterRef | null;
  /** Chapter terdekat bila nomor persis tidak ada, urut jarak terdekat. */
  nearest: ChapterRef[];
  rangeIndex: number;
}

/** Cari chapter dari teks nomor, mendukung desimal "125.5" dan koma "125,5".
 *  Tanpa request server, bekerja dari daftar yang sudah dimuat. */
export function searchChapter(chapters: ChapterRef[], query: string, size = CHAPTER_RANGE_SIZE): ChapterSearchResult | null {
  const cleaned = query.trim().replace(",", ".");
  if (!/^\d+(?:\.\d+)?$/.test(cleaned)) return null;
  const target = Number(cleaned);
  const numbered = chapters.filter((c) => c.number !== null);
  const exact = numbered.find((c) => Math.abs((c.number as number) - target) < 0.001) ?? null;
  const nearest = exact
    ? []
    : [...numbered]
        .sort((a, b) => Math.abs((a.number as number) - target) - Math.abs((b.number as number) - target))
        .slice(0, 5)
        .sort((a, b) => (b.number ?? -1) - (a.number ?? -1));
  return { exact, nearest, rangeIndex: rangeIndexForNumber(target, size) };
}
