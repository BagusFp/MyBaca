export const GENRES = [
  "Action","Adventure","Comedy","Crime","Demons","Drama","Ecchi","Fantasy","Game","Gender Bender",
  "Harem","Historical","Horror","Isekai","Josei","Magic","Martial Arts","Mature","Mecha","Medical",
  "Military","Music","Mystery","Psychological","Reincarnation","Romance","School","School Life",
  "Sci-fi","Seinen","Shoujo","Shounen","Slice of Life","Sports","Supernatural","Thriller","Tragedy",
  "Wuxia","Yaoi","Yuri",
] as const;

export function genreSlug(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export const GENRE_SLUGS = new Set(GENRES.map(genreSlug));
export const TYPES = ["manga", "manhwa", "manhua"] as const;
export type ComicType = (typeof TYPES)[number];
