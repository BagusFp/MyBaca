export type PageToken = number | "ellipsis";

export const MAX_CATALOG_PAGE = 200;

/**
 * Nomor halaman ringkas untuk layar HP.
 * Total diketahui: 1 … 8 9 10 … 40.
 * Total tidak diketahui: hanya halaman yang terbukti ada yang ditampilkan,
 * yaitu halaman awal, sekitar halaman saat ini, dan halaman berikutnya
 * bila sumber menyatakan masih ada. Tidak ada nomor terakhir karangan.
 */
export function pageWindow(current: number, total: number | null, hasNextPage: boolean): PageToken[] {
  const page = Math.max(1, Math.floor(current) || 1);
  if (total !== null && Number.isFinite(total) && total >= 1) {
    const last = Math.floor(total);
    if (last <= 7) return Array.from({ length: last }, (_, i) => i + 1);
    const pages = new Set([1, last, page - 1, page, page + 1]);
    const sorted = [...pages].filter((p) => p >= 1 && p <= last).sort((a, b) => a - b);
    const out: PageToken[] = [];
    for (const p of sorted) {
      const prev = out[out.length - 1];
      if (typeof prev === "number" && p - prev > 1) out.push("ellipsis");
      out.push(p);
    }
    return out;
  }

  const pages = new Set([1, page - 2, page - 1, page]);
  if (hasNextPage) pages.add(page + 1);
  const sorted = [...pages].filter((p) => p >= 1).sort((a, b) => a - b);
  const out: PageToken[] = [];
  for (const p of sorted) {
    const prev = out[out.length - 1];
    if (typeof prev === "number" && p - prev > 1) out.push("ellipsis");
    out.push(p);
  }
  return out;
}

/** Parse kolom lompat halaman. Di luar jangkauan dijepit ke batas yang
 *  diketahui, masukan bukan angka ditolak dengan null. */
export function parseJumpPage(input: string, total: number | null): number | null {
  const trimmed = input.trim();
  if (!/^\d{1,4}$/.test(trimmed)) return null;
  const n = Number(trimmed);
  if (!Number.isSafeInteger(n) || n < 1) return null;
  const max = total !== null && total >= 1 ? Math.floor(total) : MAX_CATALOG_PAGE;
  return Math.min(n, max);
}
