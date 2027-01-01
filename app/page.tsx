"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import ComicCard, { CardSkeletons, CoverPlaceholder, Reveal } from "@/components/ComicCard";
import { cleanCover, getHistory, useCachedFetch, useHiddenGenres, type HistoryEntry } from "@/lib/client";
import { filterByGenre } from "@/lib/genres";
import type { CatalogResponse } from "@/lib/types";

function Section({ title, kind }: { title: string; kind: string }) {
  const hidden = useHiddenGenres();
  const hide = hidden.join(",");
  const { data, error, loading, refreshing } = useCachedFetch<CatalogResponse>(
    `catalog:${kind}:${hide}`,
    `/api/catalog?kind=${kind}&hide=${encodeURIComponent(hide)}`,
  );
  const items = data ? filterByGenre(data.items, new Set(hidden)) : [];
  return (
    <section>
      <h2 className="section-title">
        {title} {refreshing && data ? <span className="refresh-dot" aria-label="Memperbarui" /> : null}
      </h2>
      {loading ? <CardSkeletons /> : null}
      {error && !data ? <div className="notice">{error}</div> : null}
      {data ? (
        <div className="card-list">
          {items.slice(0, 12).map((item, i) => (
            <Reveal key={item.slug} index={i}>
              <ComicCard item={item} />
            </Reveal>
          ))}
        </div>
      ) : null}
    </section>
  );
}

export default function HomePage() {
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  useEffect(() => {
    const load = () => setHistory(getHistory().slice(0, 3));
    load();
    window.addEventListener("mybaca:library", load);
    return () => window.removeEventListener("mybaca:library", load);
  }, []);

  return (
    <>
      {history.length > 0 ? (
        <section>
          <h2 className="section-title">Lanjut Baca</h2>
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
                    <div className="progress-track">
                      <div className="progress-fill" style={{ width: `${Math.round(h.progress * 100)}%` }} />
                    </div>
                  </div>
                </Link>
              </Reveal>
            ))}
          </div>
        </section>
      ) : null}
      <Section title="Update Terbaru" kind="latest" />
      <Section title="Populer" kind="populer" />
      <Section title="Rekomendasi" kind="recomen" />
    </>
  );
}
