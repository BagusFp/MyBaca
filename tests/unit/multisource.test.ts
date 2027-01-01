import { describe, expect, it } from "vitest";
import { chapterStats, dedupeItems, isLogoCoverUrl, normalizeTitle, rankCandidates } from "@/lib/multisource";
import type { ComicItem } from "@/lib/types";

function item(partial: Partial<ComicItem> & { title: string; slug: string }): ComicItem {
  return {
    cover: null, chapter: null, chapterNumber: null, date: null,
    type: "Manhwa", rating: null, genres: [], ...partial,
  };
}

describe("multisource", () => {
  it("normalizes titles across sources", () => {
    expect(normalizeTitle("Eleceed Bahasa Indonesia")).toBe("eleceed");
    expect(normalizeTitle("Omniscient Reader’s Viewpoint")).toBe("omniscient reader s viewpoint");
  });

  it("counts unique chapters, not raw split entries", () => {
    const stats = chapterStats([1, 1, 1.5, 2, 2, null, 92], 16);
    expect(stats.highest).toBe(92);
    expect(stats.unique).toBe(4);
  });

  it("ranks by highest chapter, unique count, images, then BacaKomik", () => {
    const ranked = rankCandidates([
      { value: "baca", source: "bacakomik" as const, stats: chapterStats([426], 21) },
      { value: "kiryuu", source: "kiryuu" as const, stats: chapterStats([433], 10) },
      { value: "ks", source: "komikstation" as const, stats: chapterStats([422], 10) },
    ]);
    expect(ranked.map((r) => r.value)).toEqual(["kiryuu", "baca", "ks"]);
    const tie = rankCandidates([
      { value: "kiryuu", source: "kiryuu" as const, stats: chapterStats([92], 16) },
      { value: "baca", source: "bacakomik" as const, stats: chapterStats([92], 16) },
    ]);
    expect(tie[0].value).toBe("baca");
  });

  it("dedupes same title and keeps source options", () => {
    const out = dedupeItems([
      item({ title: "Eleceed", slug: "883432-eleceed", source: "bacakomik", chapterNumber: 426, uniqueChapters: 426, latestImages: 21 }),
      item({ title: "Eleceed Bahasa Indonesia", slug: "eleceed", source: "kiryuu", chapterNumber: 433, uniqueChapters: 434, latestImages: 12 }),
      item({ title: "Arelyn Is Sick and Tired", slug: "arelyn-is-sick-and-tired", source: "kiryuu", chapterNumber: 92 }),
    ]);
    expect(out).toHaveLength(2);
    expect(out[0].source).toBe("kiryuu");
    expect(out[0].sources?.map((s) => s.source)).toEqual(["kiryuu", "bacakomik"]);
  });

  it("cover sumber terpilih kosong diambil dari sumber lain judul yang sama", () => {
    const out = dedupeItems([
      item({ title: "Arelyn Is Sick and Tired", slug: "arelyn-is-sick-and-tired", source: "kiryuu", chapterNumber: 92, uniqueChapters: 94, cover: null }),
      item({ title: "Arelyn Is Sick and Tired", slug: "arelyn-is-sick-and-tired", source: "komikstation", chapterNumber: 92, uniqueChapters: 93, cover: "/api/image?t=cover" }),
    ]);
    expect(out[0].source).toBe("kiryuu");
    expect(out[0].cover).toBe("/api/image?t=cover");
  });

  it("logo situs sumber dikenali bukan cover judul", () => {
    expect(isLogoCoverUrl("https://v8.kiryuu.to/wp-content/uploads/2021/05/logo-kiryuu-219671-d1yvN4qK.png")).toBe(true);
    expect(isLogoCoverUrl("https://v8.kiryuu.to/wp-content/uploads/2026/08/image_2026-08-04_112519652.png")).toBe(false);
    expect(isLogoCoverUrl(null)).toBe(false);
  });
});
