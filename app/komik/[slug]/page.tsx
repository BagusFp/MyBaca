"use client";

import Link from "next/link";
import { use, useEffect, useState } from "react";
import { CardSkeletons } from "@/components/ComicCard";
import { historyFor, isBookmarked, toggleBookmark, useCachedFetch } from "@/lib/client";
import type { ComicDetail } from "@/lib/types";

export default function DetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const { data, error, loading } = useCachedFetch<ComicDetail>(`detail:${slug}`, `/api/detail/${slug}`);
  const [bookmarked, setBookmarked] = useState(false);
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    queueMicrotask(() => setBookmarked(isBookmarked(slug)));
  }, [slug]);

  if (loading) return <CardSkeletons count={2} />;
  if (error || !data) return <div className="notice">{error || "Detail tidak ditemukan."}</div>;

  const history = historyFor(slug);
  const latest = data.chapters[0];
  const chapters = showAll ? data.chapters : data.chapters.slice(0, 60);

  return (
    <>
      <div className="detail-head">
        <div className="detail-cover">
          {data.cover ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={data.cover} alt="" />
          ) : null}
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

      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", margin: "18px 0 6px" }}>
        {history ? (
          <Link className="btn" href={`/baca/${slug}/${history.chapterSlug}`}>
            Lanjut Chapter {history.chapterNumber ?? ""}
          </Link>
        ) : latest ? (
          <Link className="btn" href={`/baca/${slug}/${data.chapters[data.chapters.length - 1].chapterSlug}`}>
            Baca dari Awal
          </Link>
        ) : null}
        {latest ? (
          <Link className="btn ghost" href={`/baca/${slug}/${latest.chapterSlug}`}>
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
              slug,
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

      <h2 className="section-title">Daftar Chapter ({data.chapters.length})</h2>
      <div className="chapter-list">
        {chapters.map((c) => (
          <Link
            key={c.chapterSlug}
            href={`/baca/${slug}/${c.chapterSlug}`}
            className={`chapter-row${history && history.chapterNumber !== null && c.number !== null && c.number < history.chapterNumber ? " read" : ""}`}
          >
            <span>{c.label}</span>
            {c.date ? <span className="date">{c.date}</span> : null}
          </Link>
        ))}
      </div>
      {!showAll && data.chapters.length > 60 ? (
        <div style={{ textAlign: "center", marginTop: 20 }}>
          <button type="button" className="btn ghost" onClick={() => setShowAll(true)}>
            Tampilkan Semua Chapter
          </button>
        </div>
      ) : null}
    </>
  );
}
