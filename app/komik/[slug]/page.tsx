"use client";

import Link from "next/link";
import { Suspense, use, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CardSkeletons, CoverPlaceholder } from "@/components/ComicCard";
import { cleanCover, historyFor, isBookmarked, toggleBookmark, useCachedFetch, useHiddenGenres } from "@/lib/client";
import { chapterRanges, rangeIndexForNumber, searchChapter } from "@/lib/chapters";
import { hiddenGenresOf } from "@/lib/genres";
import type { ComicDetail } from "@/lib/types";

function DetailInner({ slug }: { slug: string }) {
  const source = useSearchParams().get("source") ?? undefined;
  const { data, error, loading } = useCachedFetch<ComicDetail>(
    `detail:${source ?? "auto"}:${slug}`,
    `/api/detail/${slug}${source ? `?source=${source}` : ""}`,
  );
  const [bookmarked, setBookmarked] = useState(false);
  const [rangePick, setRangePick] = useState<number | null>(null);
  const [chapterQuery, setChapterQuery] = useState("");
  const hiddenGenres = useHiddenGenres();

  useEffect(() => {
    queueMicrotask(() => setBookmarked(isBookmarked(slug, data?.source)));
  }, [slug, data?.source]);

  if (loading) return <CardSkeletons count={2} />;
  if (error || !data) return <div className="notice">{error || "Detail tidak ditemukan."}</div>;

  const history = historyFor(data.slug, data.source);
  const latest = data.chapters[0];
  const first = data.chapters[data.chapters.length - 1];
  const ranges = chapterRanges(data.chapters);
  const defaultRange = history?.chapterNumber != null
    ? rangeIndexForNumber(history.chapterNumber)
    : ranges.length ? ranges[ranges.length - 1].index : 0;
  const activeRange = ranges.find((r) => r.index === (rangePick ?? defaultRange)) ?? ranges[ranges.length - 1];
  const found = chapterQuery.trim() ? searchChapter(data.chapters, chapterQuery) : null;
  const shownChapters = found
    ? found.exact ? [found.exact] : found.nearest
    : activeRange?.chapters ?? [];
  const hiddenHere = hiddenGenresOf(data.genres, new Set(hiddenGenres));

  return (
    <>
      <div className="detail-head">
        <div className="detail-cover">
          {cleanCover(data.cover) ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={cleanCover(data.cover) ?? undefined} alt="" />
          ) : (
            <CoverPlaceholder title={data.title} />
          )}
        </div>
        <div style={{ minWidth: 0 }}>
          <h1 className="detail-title">{data.title}</h1>
          <div className="meta">{data.type ?? ""}{data.status ? ` · ${data.status}` : ""}</div>
          {data.rating ? <div className="meta" style={{ marginTop: 8 }}>★ {data.rating}</div> : null}
          {data.author ? <div className="meta" style={{ marginTop: 8 }}>{data.author}</div> : null}
          <div className="chips" style={{ marginTop: 12 }}>
            {data.genres.map((g) => (
              <span key={g} className="chip">{g}</span>
            ))}
          </div>
        </div>
      </div>

      {data.synopsis ? <p className="synopsis">{data.synopsis}</p> : null}
      {hiddenHere.length > 0 ? (
        <div className="notice" style={{ marginTop: 14 }}>
          Genre judul ini sedang disembunyikan di Pengaturan. Detail tetap bisa dibuka,
          bookmark dan histori tidak dihapus.
        </div>
      ) : null}

      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", margin: "18px 0 6px" }}>
        {history ? (
          <Link className="btn" href={`/baca/${data.slug}/${history.chapterSlug}?source=${data.source ?? "bacakomik"}`}>
            Lanjut Chapter {history.chapterNumber ?? ""}
          </Link>
        ) : latest ? (
          <Link className="btn" href={`/baca/${data.slug}/${data.chapters[data.chapters.length - 1].chapterSlug}?source=${data.source ?? "bacakomik"}`}>
            Baca dari Awal
          </Link>
        ) : null}
        {latest ? (
          <Link className="btn ghost" href={`/baca/${data.slug}/${latest.chapterSlug}?source=${data.source ?? "bacakomik"}`}>
            Chapter Terbaru
          </Link>
        ) : null}
        <button
          type="button"
          className="btn ghost"
          aria-pressed={bookmarked}
          onClick={() => {
            const now = toggleBookmark({
              title: data.title,
              slug: data.slug,
              source: data.source,
              sources: data.sources,
              cover: data.cover,
              chapter: latest?.label ?? null,
              chapterNumber: latest?.number ?? null,
              date: latest?.date ?? null,
              type: data.type,
              rating: data.rating,
              genres: data.genres,
            });
            setBookmarked(now);
          }}
        >
          {bookmarked ? "Tersimpan" : "Bookmark"}
        </button>
      </div>

      {data.sources && data.sources.length > 1 ? (
        <div className="filter-row" aria-label="Pilih sumber" style={{ marginTop: 16 }}>
          {data.sources.map((option) => (
            <Link
              key={option.source}
              href={`/komik/${option.slug}?source=${option.source}`}
              className={`chip${option.source === data.source ? " active" : ""}`}
            >
              {option.source} · {option.latest !== null ? `Chapter ${option.latest}` : "?"} ({option.unique ?? "?"} unik)
            </Link>
          ))}
        </div>
      ) : null}
      <h2 className="section-title">Daftar Chapter ({data.chapters.length})</h2>
      <div className="chapter-tools">
        <input
          className="chapter-search"
          value={chapterQuery}
          onChange={(e) => setChapterQuery(e.target.value)}
          placeholder="Cari chapter, misalnya 1 atau 124.5"
          aria-label="Cari chapter"
          inputMode="decimal"
          enterKeyHint="search"
        />
        {first ? (
          <button
            type="button"
            className="btn ghost"
            onClick={() => { setChapterQuery(""); setRangePick(rangeIndexForNumber(first.number)); }}
          >
            Chapter Awal
          </button>
        ) : null}
        {latest ? (
          <button
            type="button"
            className="btn ghost"
            onClick={() => { setChapterQuery(""); setRangePick(rangeIndexForNumber(latest.number)); }}
          >
            Chapter Terbaru
          </button>
        ) : null}
      </div>
      {found && !found.exact ? (
        <p className="synopsis">Chapter persis tidak ada. Ini yang terdekat.</p>
      ) : null}
      {!found && ranges.length > 1 ? (
        <div className="filter-row" aria-label="Rentang chapter" style={{ marginTop: 12 }}>
          {ranges.map((range) => (
            <button
              key={range.index}
              type="button"
              className={`chip${activeRange?.index === range.index ? " active" : ""}`}
              aria-pressed={activeRange?.index === range.index}
              onClick={() => setRangePick(range.index)}
            >
              {range.label}
            </button>
          ))}
        </div>
      ) : null}
      <div className="chapter-list">
        {shownChapters.map((c) => (
          <Link
            key={c.chapterSlug}
            href={`/baca/${data.slug}/${c.chapterSlug}?source=${data.source ?? "bacakomik"}`}
            className={`chapter-row${history && history.chapterNumber !== null && c.number !== null && c.number < history.chapterNumber ? " read" : ""}`}
          >
            <span>{c.label}</span>
            {c.date ? <span className="date">{c.date}</span> : null}
          </Link>
        ))}
      </div>
      {shownChapters.length === 0 ? <div className="notice">Chapter tidak ditemukan.</div> : null}
    </>
  );
}

export default function DetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  return (
    <Suspense fallback={<CardSkeletons count={2} />}>
      <DetailInner slug={slug} />
    </Suspense>
  );
}
