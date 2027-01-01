"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import ComicCard, { CardSkeletons, Reveal } from "@/components/ComicCard";
import { getHistory, useCachedFetch, type HistoryEntry } from "@/lib/client";
import type { CatalogResponse } from "@/lib/types";

function Section({ title, kind }: { title: string; kind: string }) {
  const { data, error, loading, refreshing } = useCachedFetch<CatalogResponse>(
    `catalog:${kind}`,
    `/api/catalog?kind=${kind}`,
  );
  return (
    <section>
      <h2 className="section-title">
        {title} {refreshing && data ? <span className="refresh-dot" aria-label="Memperbarui" /> : null}
      </h2>
      {loading ? <CardSkeletons /> : null}
      {error && !data ? <div className="notice">{error}</div> : null}
      {data ? (
        <div className="card-list">
          {data.items.slice(0, 12).map((item, i) => (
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
                <Link href={`/baca/${h.slug}/${h.chapterSlug}`} className="card">
                  <div className="card-cover">
                    {h.cover ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={h.cover} alt="" loading="lazy" />
                    ) : null}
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
