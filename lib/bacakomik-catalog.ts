import type { ComicItem } from "./types";
import { formatChapter } from "./validation";

export interface ParsedCatalog {
  items: ComicItem[];
  hasNextPage: boolean;
  page: number;
  totalPages: number | null;
}

function decodeEntities(value: string): string {
  return value
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code: string) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;|&#039;/g, "'")
    .replace(/&hellip;/g, "…")
    .replace(/&laquo;/g, "«")
    .replace(/&raquo;/g, "»")
    .replace(/&amp;/g, "&")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function totalFromHtml(html: string, page: number): number | null {
  const laman = html.match(/Laman\s+\d+\s+dari\s+(\d+)/i);
  if (laman) return Number(laman[1]);
  const pagination = html.match(/<div class="pagination">([\s\S]*?)<\/div>/i)?.[1];
  if (!pagination) return null;
  const numbers = [...pagination.matchAll(/class="page-numbers(?: current)?"[^>]*>(\d+)</g)].map((m) => Number(m[1]));
  if (!numbers.length) return null;
  // Di halaman terakhir nomor terbesar adalah halaman saat ini. Di halaman
  // lain tautan nomor terbesar adalah halaman terakhir dari sumber.
  return Math.max(page, ...numbers);
}

/**
 * Parser katalog BacaKomik langsung. API Sanka untuk genre/tipe/latest tidak
 * memberi total halaman dan parameter page-nya berhenti berubah sesudah
 * beberapa halaman, jadi daftar berpaginasi dibaca dari HTML sumbernya.
 * Script iklan mereka tidak pernah dijalankan, hanya teks kartu yang diambil.
 */
export function parseBacaKomikCatalog(
  html: string,
  page: number,
  genres: string[] = [],
): ParsedCatalog {
  const totalPages = totalFromHtml(html, page);
  const main = html.split(/<div class="pagination">/i)[0];
  const chunks = main.split(/<div class="animepost">/i).slice(1);
  const items: ComicItem[] = [];

  for (const chunk of chunks) {
    const slug = chunk.match(/href="https:\/\/bacakomik\.cx\/komik\/([a-z0-9-]+)\/"/i)?.[1];
    const titleRaw = chunk.match(/<div class="tt">\s*<h4>([\s\S]*?)<\/h4>/i)?.[1];
    if (!slug || !titleRaw) continue;
    const title = decodeEntities(titleRaw);
    if (!title) continue;

    const cover = chunk.match(/data-lazy-src="(https:\/\/[^"]+)"/i)?.[1]?.replace(/&amp;/g, "&") ?? null;
    const type = chunk.match(/class="typeflag\s+([A-Za-z]+)"/i)?.[1] ?? null;
    const chapterMatch = chunk.match(/class="lsch">[\s\S]*?Ch\.\s*([\d.]+)/i);
    const chapterNumber = chapterMatch ? Number(chapterMatch[1]) : null;
    const date = chunk.match(/class="datech">([\s\S]*?)<\/span>/i)?.[1];
    const rating = chunk.match(/class="rating">[\s\S]*?<i>([\d.]+)<\/i>/i)?.[1] ?? null;

    items.push({
      title,
      slug,
      cover,
      chapter: chapterNumber !== null && Number.isFinite(chapterNumber) ? formatChapter(chapterNumber) : null,
      chapterNumber: chapterNumber !== null && Number.isFinite(chapterNumber) ? chapterNumber : null,
      date: date ? decodeEntities(date) : null,
      type: type ? type[0].toUpperCase() + type.slice(1).toLowerCase() : null,
      rating,
      genres,
      source: "bacakomik",
    });
  }

  const pagination = html.match(/<div class="pagination">([\s\S]*?)<\/div>/i)?.[1] ?? "";
  const hasNextPage = /class="next page-numbers"/i.test(pagination) ||
    (totalPages !== null && page < totalPages && items.length > 0);
  return { items, hasNextPage, page, totalPages };
}
