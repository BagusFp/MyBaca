"use client";

import { useEffect, useRef, useState } from "react";
import { SENSITIVE_SLUGS } from "./genres";
import type { ComicItem, SourceId } from "./types";

export interface Bookmark extends ComicItem {
  savedAt: number;
}

export interface HistoryEntry {
  slug: string;
  source?: SourceId;
  title: string;
  cover: string | null;
  chapterSlug: string;
  chapterNumber: number | null;
  progress: number;
  updatedAt: number;
}

const BOOKMARKS_KEY = "mybaca:bookmarks";
const HISTORY_KEY = "mybaca:history";
const CACHE_PREFIX = "mybaca:cache:";
const HIDDEN_GENRES_KEY = "mybaca:hidden-genres";
const SENSITIVE_KEY = "mybaca:sensitive-content";

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage penuh, abaikan */
  }
}

export function getBookmarks(): Bookmark[] {
  return readJson<Bookmark[]>(BOOKMARKS_KEY, []);
}

export function isBookmarked(slug: string, source?: SourceId): boolean {
  return getBookmarks().some((b) => b.slug === slug && (b.source ?? "bacakomik") === (source ?? "bacakomik"));
}

export function toggleBookmark(item: ComicItem): boolean {
  const list = getBookmarks();
  const exists = list.some((b) => b.slug === item.slug && (b.source ?? "bacakomik") === (item.source ?? "bacakomik"));
  const next = exists
    ? list.filter((b) => !(b.slug === item.slug && (b.source ?? "bacakomik") === (item.source ?? "bacakomik")))
    : [{ ...item, savedAt: Date.now() }, ...list];
  writeJson(BOOKMARKS_KEY, next);
  window.dispatchEvent(new Event("mybaca:library"));
  return !exists;
}

export function getHistory(): HistoryEntry[] {
  return readJson<HistoryEntry[]>(HISTORY_KEY, []).sort((a, b) => b.updatedAt - a.updatedAt);
}

export function saveHistory(entry: HistoryEntry) {
  const list = getHistory().filter((h) => !(h.slug === entry.slug && (h.source ?? "bacakomik") === (entry.source ?? "bacakomik")));
  writeJson(HISTORY_KEY, [entry, ...list].slice(0, 60));
  window.dispatchEvent(new Event("mybaca:library"));
}

export function historyFor(slug: string, source?: SourceId): HistoryEntry | null {
  return getHistory().find((h) => h.slug === slug && (!source || (h.source ?? "bacakomik") === source)) ?? null;
}

/** Cache-first fetch: data lama tampil seketika, refresh di latar. */
export function useCachedFetch<T>(key: string, url: string) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const first = useRef(true);

  useEffect(() => {
    let cancelled = false;
    const cached = readJson<T | null>(CACHE_PREFIX + key, null);
    queueMicrotask(() => {
      if (cancelled) return;
      if (cached) setData(cached);
      else if (first.current) setData(null);
      first.current = false;
      setRefreshing(true);
    });
    fetch(url)
      .then(async (res) => {
        const json = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
        if (!res.ok || !json) throw new Error(json?.error || "Gagal memuat data.");
        if (cancelled) return;
        setData(json);
        setError(null);
        writeJson(CACHE_PREFIX + key, json);
      })
      .catch((e: Error) => {
        if (!cancelled && !cached) setError(e.message);
      })
      .finally(() => {
        if (!cancelled) setRefreshing(false);
      });
    return () => {
      cancelled = true;
    };
  }, [key, url]);

  return { data, error, refreshing, loading: data === null && !error };
}

/** Satu tombol Sensitive Content untuk semua genre sensitif/18+.
 *  Default mati. Pengaturan lama per genre dimigrasikan dengan aman:
 *  hanya dianggap nyala kalau dulu semua genre sensitif memang dinyalakan. */
export function getSensitiveContent(): boolean {
  try {
    const raw = localStorage.getItem(SENSITIVE_KEY);
    if (raw !== null) return raw === "1";
    const old = localStorage.getItem(HIDDEN_GENRES_KEY);
    if (old === null) return false;
    const parsed = JSON.parse(old) as unknown;
    if (!Array.isArray(parsed)) return false;
    const hidden = new Set(parsed.filter((x): x is string => typeof x === "string"));
    return SENSITIVE_SLUGS.every((slug) => !hidden.has(slug));
  } catch {
    return false;
  }
}

export function setSensitiveContent(on: boolean) {
  try {
    localStorage.setItem(SENSITIVE_KEY, on ? "1" : "0");
    localStorage.removeItem(HIDDEN_GENRES_KEY);
  } catch { /* abaikan */ }
  window.dispatchEvent(new Event("mybaca:genres"));
}

export function useSensitiveContent(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const load = () => setOn(getSensitiveContent());
    load();
    window.addEventListener("mybaca:genres", load);
    window.addEventListener("storage", load);
    return () => {
      window.removeEventListener("mybaca:genres", load);
      window.removeEventListener("storage", load);
    };
  }, []);
  return on;
}

/** Slug genre yang disembunyikan saat Sensitive Content mati. */
export function getHiddenGenres(): string[] {
  return getSensitiveContent() ? [] : [...SENSITIVE_SLUGS];
}

export function useHiddenGenres(): string[] {
  const on = useSensitiveContent();
  return on ? [] : [...SENSITIVE_SLUGS];
}

/** Cover lama yang tersimpan bisa berupa logo situs sumber (mis. logo
 *  Kiryuu), bukan cover judul. Token proxy membawa URL aslinya, jadi bisa
 *  dikenali dan diperlakukan sebagai tidak ada cover. */
export function cleanCover(cover: string | null | undefined): string | null {
  if (!cover) return null;
  try {
    const t = new URLSearchParams(cover.split("?")[1] ?? "").get("t");
    if (t) {
      const payload = t.split(".")[0].replace(/-/g, "+").replace(/_/g, "/");
      const url = atob(payload);
      if (/logo[-_]/i.test(url)) return null;
    }
  } catch { /* biarkan apa adanya */ }
  return cover;
}

export function prefetchDetail(slug: string, source?: SourceId) {
  const key = CACHE_PREFIX + `detail:${source ?? "auto"}:${slug}`;
  if (localStorage.getItem(key)) return;
  fetch(`/api/detail/${slug}${source ? `?source=${source}` : ""}`)
    .then((r) => (r.ok ? r.json() : null))
    .then((json) => {
      if (json) writeJson(key, json);
    })
    .catch(() => {});
}

let lenisInstance: { scrollTo: (target: number, opts?: object) => void } | null = null;
export function setLenis(instance: typeof lenisInstance) {
  lenisInstance = instance;
}

export function smoothScrollBy(delta: number) {
  const target = Math.max(0, window.scrollY + delta);
  if (lenisInstance) lenisInstance.scrollTo(target, { duration: 0.55 });
  else window.scrollTo({ top: target, behavior: "smooth" });
}

export function smoothScrollTop() {
  if (lenisInstance) lenisInstance.scrollTo(0, { duration: 0.7 });
  else window.scrollTo({ top: 0, behavior: "smooth" });
}
