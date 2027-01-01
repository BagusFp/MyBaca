import type { CatalogResponse, ChapterData, ComicDetail, ComicItem } from "./types";
import { imageProxyPath } from "./security";

const img = (name: string) => imageProxyPath(`https://fixture.mybaca.test/${name}.svg`);

function item(partial: Partial<ComicItem> & { title: string; slug: string }): ComicItem {
  return {
    cover: img(partial.slug),
    chapter: "Chapter 10",
    chapterNumber: 10,
    date: "1 jam lalu",
    type: "Manhwa",
    rating: "7.00",
    genres: [],
    ...partial,
  };
}

export const EVIL_SLUG = "shut-up-evil-dragon-i-dont-want-to-raise-a-child-with-you-anymore";

export const fixtureItems: ComicItem[] = [
  item({
    title: "Shut Up, Evil Dragon! I Don't Want to Raise a Child With You Anymore",
    slug: EVIL_SLUG,
    chapter: "Chapter 125",
    chapterNumber: 125,
    date: "7 hari yang lalu",
    type: "Manhua",
    rating: "7.13",
    genres: ["Action", "Adventure", "Drama", "Fantasy", "Romance", "Seinen"],
  }),
  item({ title: "Became The Patron Of Villains", slug: "became-the-patron-of-villains", chapter: "Chapter 67", chapterNumber: 67, rating: "7.30" }),
  item({ title: "Serena", slug: "serena", chapter: "Chapter 80", chapterNumber: 80, rating: "7.00", genres: ["Historical", "Romance"] }),
  item({ title: "<script>alert(1)</script> Judul Aman", slug: "judul-aman", chapter: "Chapter 3", chapterNumber: 3, type: "Manga" }),
  item({ title: "Solo Leveling", slug: "solo-leveling", chapter: "Chapter 200", chapterNumber: 200, rating: "8.60" }),
  // Pola BacaKomik asli: slug judul berawalan angka, slug chapter tanpa awalan.
  item({ title: "Eleceed", slug: "883432-eleceed", chapter: "Chapter 426", chapterNumber: 426, rating: "8.90" }),
  item({
    title: "Omniscient Reader's Viewpoint",
    slug: "478804-omniscient-readers-viewpoint",
    chapter: "Chapter 321",
    chapterNumber: 321,
    rating: "8.80",
  }),
];

export function fixtureCatalog(kind: string, query?: string): CatalogResponse {
  let items = fixtureItems;
  if (kind === "search" && query) {
    const q = query.toLowerCase();
    items = fixtureItems.filter((i) => i.title.toLowerCase().includes(q) || i.slug.includes(q.replace(/\s+/g, "-")));
  }
  if (kind === "genre") items = fixtureItems.filter((i) => i.genres.includes("Historical") || i.slug === "serena");
  return { items, hasNextPage: false, page: 1 };
}

export function fixtureDetail(slug: string): ComicDetail | null {
  const found = fixtureItems.find((i) => i.slug === slug);
  if (!found) return null;
  const latest = found.chapterNumber ?? 10;
  const chapters = [];
  for (let n = latest; n >= Math.max(1, latest - 4); n--) {
    chapters.push({
      number: n,
      label: `Chapter ${n}`,
      chapterSlug: `${slug.replace(/^\d+-/, "")}-chapter-${n}`,
      date: n === latest ? "7 hari yang lalu" : "1 minggu yang lalu",
    });
  }
  return {
    title: found.title,
    slug,
    cover: found.cover,
    rating: found.rating,
    status: "Berjalan",
    type: found.type,
    author: "Fixture Author",
    release: "2024",
    synopsis: "Sinopsis contoh untuk pengujian MyBaca.",
    genres: found.genres.length ? found.genres : ["Fantasy", "Romance"],
    chapters,
  };
}

export function fixtureChapter(slug: string, chapterSlug: string): ChapterData {
  const m = chapterSlug.match(/-chapter-(\d+)/);
  const number = m ? Number(m[1]) : null;
  const count = number === 125 ? 17 : 6;
  const images = Array.from({ length: count }, (_, i) =>
    imageProxyPath(`https://fixture.mybaca.test/${slug}-${number}-${i + 1}.svg`),
  ).filter((x): x is string => Boolean(x));
  const found = fixtureItems.find((i) => i.slug === slug);
  return {
    title: `${found?.title ?? slug} Chapter ${number ?? ""}`.trim(),
    slug,
    chapterSlug,
    number,
    images,
  };
}
