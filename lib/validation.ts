import { GENRE_SLUGS, TYPES } from "./genres";

const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,180}$/;

export function isValidSlug(value: string): boolean {
  return SLUG_RE.test(value) && !value.includes("--");
}

export function isValidChapterSlug(value: string): boolean {
  return SLUG_RE.test(value) && value.includes("-chapter-");
}

/**
 * BacaKomik memberi sebagian judul slug berawalan angka, misalnya
 * "883432-eleceed" dan "478804-omniscient-readers-viewpoint", tetapi slug
 * chapternya tanpa awalan itu: "eleceed-chapter-426". Chapter sah kalau
 * cocok dengan slug judul utuh atau slug judul tanpa awalan angka.
 */
export function isChapterOfComic(slug: string, chapterSlug: string): boolean {
  if (!isValidSlug(slug) || !isValidChapterSlug(chapterSlug)) return false;
  const chapterBase = chapterSlug.replace(/-chapter-[^-]+(?:-\d+)?(?:-end)?$/, "");
  const bases = new Set([slug, slug.replace(/^\d+-/, "")]);
  // Sebagian judul slug katalognya pendek, slug chapternya memakai judul
  // lengkap dengan subjudul, misalnya "shangri-la-frontier" dan
  // "shangri-la-frontier-kusoge-hunter-...-chapter-291". Kebalikannya juga
  // bisa terjadi. Keduanya sah selama yang satu awalan utuh yang lain.
  return [...bases].some(
    (base) =>
      base &&
      (chapterBase === base || chapterBase.startsWith(`${base}-`) || base.startsWith(`${chapterBase}-`)),
  );
}

export function cleanQuery(value: string): string | null {
  const q = value.trim().replace(/\s+/g, " ");
  if (q.length < 2 || q.length > 80) return null;
  if (/[<>\u0000-\u001f]/.test(q)) return null;
  return q;
}

export function isValidGenre(value: string): boolean {
  return GENRE_SLUGS.has(value);
}

export function isValidType(value: string): boolean {
  return (TYPES as readonly string[]).includes(value);
}

export function parsePage(value: string | null): number | null {
  if (value === null) return 1;
  if (!/^\d{1,3}$/.test(value)) return null;
  const n = Number(value);
  return n >= 1 && n <= 200 ? n : null;
}

export function parseChapterNumber(chapterSlug: string): number | null {
  const m = chapterSlug.match(/-chapter-(\d+)(?:-(\d+))?(?:-end)?\/?$/);
  if (!m) return null;
  return m[2] ? Number(`${m[1]}.${m[2]}`) : Number(m[1]);
}

export function formatChapter(n: number | null): string {
  if (n === null) return "Chapter ?";
  return `Chapter ${Number.isInteger(n) ? n : String(n).replace(".", ".")}`;
}
