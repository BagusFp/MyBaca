import { GENRE_SLUGS, TYPES } from "./genres";

const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,180}$/;

export function isValidSlug(value: string): boolean {
  return SLUG_RE.test(value) && !value.includes("--");
}

export function isValidChapterSlug(value: string): boolean {
  return SLUG_RE.test(value) && value.includes("-chapter-");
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
  const m = chapterSlug.match(/-chapter-(\d+)(?:-(\d+))?\/?$/);
  if (!m) return null;
  return m[2] ? Number(`${m[1]}.${m[2]}`) : Number(m[1]);
}

export function formatChapter(n: number | null): string {
  if (n === null) return "Chapter ?";
  return `Chapter ${Number.isInteger(n) ? n : String(n).replace(".", ".")}`;
}
