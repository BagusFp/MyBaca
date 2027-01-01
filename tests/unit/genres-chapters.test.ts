import { describe, expect, it } from "vitest";
import {
  DEFAULT_HIDDEN_SLUGS,
  GENRES,
  GENRE_SLUGS,
  canonicalGenres,
  filterByGenre,
  genreSlugsOf,
  parseHiddenParam,
} from "@/lib/genres";
import { chapterRanges, rangeIndexForNumber, searchChapter } from "@/lib/chapters";
import type { ChapterRef } from "@/lib/types";

const ref = (number: number): ChapterRef => ({
  number,
  label: `Chapter ${number}`,
  chapterSlug: `judul-chapter-${String(number).replace(".", "-")}`,
  date: null,
});

describe("pengaturan genre", () => {
  it("default aman: sensitif dan 18+ mati, genre biasa nyala", () => {
    for (const slug of ["yaoi", "yuri", "ecchi", "mature", "adult", "smut", "doujinshi", "gender-bender", "harem"]) {
      expect(DEFAULT_HIDDEN_SLUGS).toContain(slug);
    }
    for (const slug of ["action", "romance", "historical", "josei", "seinen"]) {
      expect(DEFAULT_HIDDEN_SLUGS).not.toContain(slug);
    }
  });

  it("genre kosong hasil audit tidak ada di whitelist, yang sedikit tetap ada", () => {
    expect(GENRES).toHaveLength(56);
    for (const slug of ["4-koma", "academy", "adaptation", "age-gap", "animals", "anthology", "apocalypse", "cooking", "oneshot"]) {
      expect(GENRE_SLUGS.has(slug)).toBe(false);
    }
    // Isinya sedikit tapi terbukti ada, jadi dipertahankan.
    for (const slug of ["game", "genderswap", "loli", "monster-girls", "ninja", "yaoi", "wuxia"]) {
      expect(GENRE_SLUGS.has(slug)).toBe(true);
    }
  });

  it("label gabungan dan alias antar sumber dikenali", () => {
    expect(genreSlugsOf("Action Adventure")).toEqual(["action", "adventure"]);
    expect(genreSlugsOf("Fantasy. Shounen")).toEqual(["fantasy", "shounen"]);
    expect(genreSlugsOf("Hentai")).toEqual(["adult"]);
    expect(genreSlugsOf("Girls' Love")).toEqual(["girls-love"]);
    expect(genreSlugsOf("2026")).toEqual([]);
    expect(canonicalGenres(["Shoujo Ai", "Romance"])).toEqual(["Shoujo Ai", "Romance"]);
  });

  it("judul bergenre tersembunyi tidak tampil, yang lain tetap", () => {
    const items = [
      { title: "A", genres: ["Romance", "Yaoi"] },
      { title: "B", genres: ["Romance", "Historical"] },
      { title: "C", genres: [] },
    ];
    const out = filterByGenre(items, new Set(DEFAULT_HIDDEN_SLUGS));
    expect(out.map((i) => i.title)).toEqual(["B", "C"]);
    // Sensitive Content nyala berarti tidak ada genre yang disembunyikan.
    expect(filterByGenre(items, new Set()).map((i) => i.title)).toEqual(["A", "B", "C"]);
  });

  it("parameter hide hanya menerima slug genre yang dikenal", () => {
    expect([...parseHiddenParam("yaoi,adult,ngawur,2026")]).toEqual(["yaoi", "adult"]);
    expect(parseHiddenParam(null).size).toBe(0);
  });
});

describe("rentang dan cari chapter", () => {
  const chapters = Array.from({ length: 426 }, (_, i) => ref(426 - i));

  it("membagi chapter ratusan per 50", () => {
    const ranges = chapterRanges(chapters);
    expect(ranges.map((r) => r.label)).toEqual([
      "1-50", "51-100", "101-150", "151-200", "201-250",
      "251-300", "301-350", "351-400", "401-450",
    ]);
    expect(ranges[0].chapters).toHaveLength(50);
    expect(ranges[0].chapters[0].number).toBe(50);
    expect(ranges[8].chapters[0].number).toBe(426);
  });

  it("chapter desimal masuk rentang nomor bulatnya", () => {
    const ranges = chapterRanges([ref(125), ref(124.5), ref(51), ref(50.5), ref(1)]);
    const byLabel = new Map(ranges.map((r) => [r.label, r.chapters.map((c) => c.number)]));
    expect(byLabel.get("101-150")).toEqual([125, 124.5]);
    expect(byLabel.get("51-100")).toEqual([51, 50.5]);
    expect(byLabel.get("1-50")).toEqual([1]);
    expect(rangeIndexForNumber(124.5)).toBe(2);
    expect(rangeIndexForNumber(1)).toBe(0);
  });

  it("cari nomor persis, desimal, dan terdekat", () => {
    const withDecimal = [ref(125), ref(124.5), ref(124), ref(3), ref(1)];
    expect(searchChapter(withDecimal, "124.5")?.exact?.number).toBe(124.5);
    expect(searchChapter(withDecimal, "124,5")?.exact?.number).toBe(124.5);
    expect(searchChapter(withDecimal, "1")?.exact?.number).toBe(1);
    const near = searchChapter(withDecimal, "122");
    expect(near?.exact).toBeNull();
    expect(near?.nearest.map((c) => c.number)).toContain(124);
    expect(searchChapter(withDecimal, "abc")).toBeNull();
  });
});
