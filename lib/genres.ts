// Daftar genre yang terbukti punya isi di katalog genre BacaKomik.
// Audit 2027-01-01 ke halaman pertama tiap genre, termasuk genre sensitif:
// 56 genre berisi, 9 genre kosong dihapus karena BacaKomik 404 dan
// Sanka 500, yaitu 4-Koma, Academy, Adaptation, Age Gap, Animals,
// Anthology, Apocalypse, Cooking, dan Oneshot. Label sampah seperti
// "2026", "Actio", "Life", dan genre gabungan juga tidak dimasukkan.
export const GENRES = [
  "Action", "Adult", "Adventure", "Comedy", "Crime", "Demons",
  "Doujinshi", "Drama", "Ecchi", "Fantasy", "Game", "Gender Bender", "Genderswap",
  "Girls' Love", "Harem", "Historical", "Horror", "Isekai", "Josei", "Loli",
  "Lolicon", "Magic", "Magical Girls", "Martial Arts", "Mature", "Mecha",
  "Medical", "Military", "Monster Girls", "Monsters", "Music", "Mystery", "Ninja",
  "Philosophical", "Psychological", "Reincarnation", "Romance",
  "School", "School Life", "Sci-fi", "Seinen", "Shotacon", "Shoujo", "Shoujo Ai",
  "Shounen", "Shounen Ai", "Slice of Life", "Smut", "Sports", "Superhero",
  "Supernatural", "Thriller", "Tragedy", "Wuxia", "Yaoi", "Yuri",
] as const;

export type GenreName = (typeof GENRES)[number];

export const SENSITIVE_GENRES = [
  "Adult", "Doujinshi", "Ecchi", "Gender Bender", "Genderswap", "Girls' Love",
  "Harem", "Loli", "Lolicon", "Mature", "Shotacon", "Shoujo Ai", "Shounen Ai",
  "Smut", "Yaoi", "Yuri",
] as const;

// Satu tombol Sensitive Content mengendalikan semua genre sensitif/18+
// sekaligus. Default mati, jadi semuanya tersembunyi sampai dinyalakan.
export const DEFAULT_HIDDEN_GENRES = SENSITIVE_GENRES;

export function genreSlug(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export const GENRE_SLUGS = new Set<string>(GENRES.map(genreSlug));
export const SENSITIVE_SLUGS = SENSITIVE_GENRES.map(genreSlug);
export const DEFAULT_HIDDEN_SLUGS = SENSITIVE_SLUGS;
export const TYPES = ["manga", "manhwa", "manhua"] as const;
export type ComicType = (typeof TYPES)[number];

const BY_SLUG = new Map<string, string>(GENRES.map((g) => [genreSlug(g), g]));

// Alias label antar sumber. "Hentai" tidak muncul di daftar genre BacaKomik
// atau Komikstation saat diaudit, tetapi kalau label itu muncul di detail
// sumber mana pun, perlakukan sebagai Adult yang defaultnya mati.
const ALIASES: Record<string, string> = {
  "boys-love": "yaoi",
  "bl": "yaoi",
  "gl": "girls-love",
  "hentai": "adult",
  "science-fiction": "sci-fi",
  "gender-swap": "genderswap",
  "shojo": "shoujo",
  "shonen": "shounen",
};

export function genreSlugsOf(raw: string): string[] {
  const slug = genreSlug(raw);
  if (!slug) return [];
  const direct = ALIASES[slug] ?? (GENRE_SLUGS.has(slug) ? slug : null);
  if (direct) return [direct];
  const words = slug.split("-");
  const out: string[] = [];
  for (let i = 0; i < words.length;) {
    let matched: string | null = null;
    let width = 0;
    for (let w = Math.min(3, words.length - i); w >= 1; w--) {
      const cand = words.slice(i, i + w).join("-");
      const hit = ALIASES[cand] ?? (GENRE_SLUGS.has(cand) ? cand : null);
      if (hit) { matched = hit; width = w; break; }
    }
    if (matched) { out.push(matched); i += width; }
    else i += 1;
  }
  return [...new Set(out)];
}

export function canonicalGenres(raw: string[]): string[] {
  const slugs = [...new Set(raw.flatMap(genreSlugsOf))];
  return slugs.map((s) => BY_SLUG.get(s) ?? s);
}

export function hiddenGenresOf(genres: string[], hidden: ReadonlySet<string>): string[] {
  if (!hidden.size) return [];
  return [...new Set(genres.flatMap(genreSlugsOf))].filter((s) => hidden.has(s));
}

export function isHiddenByGenre(genres: string[], hidden: ReadonlySet<string>): boolean {
  return hiddenGenresOf(genres, hidden).length > 0;
}

export function filterByGenre<T extends { genres: string[] }>(items: T[], hidden: ReadonlySet<string>): T[] {
  if (!hidden.size) return items;
  return items.filter((item) => !isHiddenByGenre(item.genres, hidden));
}

export function parseHiddenParam(value: string | null): Set<string> {
  if (!value) return new Set();
  return new Set(
    value.split(",").map((s) => s.trim().toLowerCase()).filter((s) => GENRE_SLUGS.has(s)).slice(0, GENRES.length),
  );
}
