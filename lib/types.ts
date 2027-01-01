export interface ComicItem {
  title: string;
  slug: string;
  cover: string | null;
  chapter: string | null;
  chapterNumber: number | null;
  date: string | null;
  type: string | null;
  rating: string | null;
  genres: string[];
}

export interface ChapterRef {
  number: number | null;
  label: string;
  chapterSlug: string;
  date: string | null;
}

export interface ComicDetail {
  title: string;
  slug: string;
  cover: string | null;
  rating: string | null;
  status: string | null;
  type: string | null;
  author: string | null;
  release: string | null;
  synopsis: string | null;
  genres: string[];
  chapters: ChapterRef[];
}

export interface ChapterData {
  title: string;
  slug: string;
  chapterSlug: string;
  number: number | null;
  images: string[];
}

export interface CatalogResponse {
  items: ComicItem[];
  hasNextPage: boolean;
  page: number;
}
