"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import ComicCard, { CoverPlaceholder, Reveal } from "@/components/ComicCard";
import { cleanCover, getBookmarks, getHistory, type Bookmark, type HistoryEntry } from "@/lib/client";

export default function LibraryPage() {
  const [bookmarks, setBookmarks] = useState<Bookmark[]>([]);
  const [history, setHistory] = useState<HistoryEntry[]>([]);

  useEffect(() => {
    const load = () => {
      setBookmarks(getBookmarks());
      setHistory(getHistory());
    };
    load();
    window.addEventListener("mybaca:library", load);
    return () => window.removeEventListener("mybaca:library", load);
  }, []);

  return (
    <>
      <h2 className="section-title">Lanjut Baca</h2>
      {history.length === 0 ? (
        <div className="notice">Belum ada histori baca. Buka satu chapter, nanti muncul di sini.</div>
      ) : (
        <div className="card-list">
          {history.map((h, i) => (
            <Reveal key={h.slug} index={i}>
              <Link href={`/baca/${h.slug}/${h.chapterSlug}?source=${h.source ?? "bacakomik"}`} className="card">
                <div className="card-cover">
                  {cleanCover(h.cover) ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={cleanCover(h.cover) ?? undefined} alt="" loading="lazy" />
                  ) : (
                    <CoverPlaceholder title={h.title} />
                  )}
                </div>
                <div className="card-body">
                  <div className="card-title">{h.title}</div>
                  <div className="meta">Chapter {h.chapterNumber ?? "?"} · {Math.round(h.progress * 100)}%</div>
                  <div className="progress-track" role="progressbar" aria-valuenow={Math.round(h.progress * 100)}>
                    <div className="progress-fill" style={{ width: `${Math.round(h.progress * 100)}%` }} />
                  </div>
                </div>
              </Link>
            </Reveal>
          ))}
        </div>
      )}

      <h2 className="section-title">Bookmark</h2>
      {bookmarks.length === 0 ? (
        <div className="notice">Belum ada bookmark. Tekan tombol Bookmark di halaman detail komik.</div>
      ) : (
        <div className="card-list">
          {bookmarks.map((b, i) => {
            const h = history.find((x) => x.slug === b.slug);
            const newCount =
              b.chapterNumber !== null && h?.chapterNumber != null
                ? Math.max(0, Math.floor(b.chapterNumber - h.chapterNumber))
                : 0;
            return (
              <Reveal key={b.slug} index={i}>
                <ComicCard item={b} progress={h?.progress} newCount={newCount} />
              </Reveal>
            );
          })}
        </div>
      )}
    </>
  );
}
