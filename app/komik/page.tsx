"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import ComicCard, { CardSkeletons, Reveal } from "@/components/ComicCard";
import { useCachedFetch } from "@/lib/client";
import { GENRES, genreSlug } from "@/lib/genres";
import type { CatalogResponse } from "@/lib/types";

function KomikInner() {
  const params = useSearchParams();
  const q = params.get("q") ?? "";
  const [genre, setGenre] = useState<string | null>(null);
  const [type, setType] = useState<string | null>(null);
  const [page, setPage] = useState(1);

  const kind = q ? "search" : genre ? "genre" : type ? "type" : "latest";
  const value = q || genre || type || "";
  const { data, error, loading, refreshing } = useCachedFetch<CatalogResponse>(
    `catalog:${kind}:${value}:${page}`,
    `/api/catalog?kind=${kind}&value=${encodeURIComponent(value)}&page=${page}`,
  );

  return (
    <>
      <h2 className="section-title">
        {q ? `Hasil untuk “${q}”` : "Komik"}{" "}
        {refreshing && data ? <span className="refresh-dot" aria-label="Memperbarui" /> : null}
      </h2>
      {!q ? (
        <>
          <div className="filter-row" aria-label="Filter tipe">
            {[null, "manhwa", "manhua", "manga"].map((t) => (
              <button
                key={t ?? "semua"}
                type="button"
                className={`chip${type === t ? " active" : ""}`}
                onClick={() => {
                  setType(t);
                  setGenre(null);
                  setPage(1);
                }}
              >
                {t ? t[0].toUpperCase() + t.slice(1) : "Semua Tipe"}
              </button>
            ))}
          </div>
          <div className="filter-row" aria-label="Filter genre">
            <button
              type="button"
              className={`chip${genre === null ? " active" : ""}`}
              onClick={() => {
                setGenre(null);
                setPage(1);
              }}
            >
              Semua Genre
            </button>
            {GENRES.map((g) => {
              const slug = genreSlug(g);
              return (
                <button
                  key={slug}
                  type="button"
                  className={`chip${genre === slug ? " active" : ""}`}
                  onClick={() => {
                    setGenre(slug);
                    setType(null);
                    setPage(1);
                  }}
                >
                  {g}
                </button>
              );
            })}
          </div>
        </>
      ) : null}
      {loading ? <CardSkeletons /> : null}
      {error && !data ? <div className="notice">{error}</div> : null}
      {data && data.items.length === 0 ? <div className="notice">Tidak ada komik yang cocok.</div> : null}
      {data ? (
        <div className="card-list">
          {data.items.map((item, i) => (
            <Reveal key={item.slug} index={i}>
              <ComicCard item={item} />
            </Reveal>
          ))}
        </div>
      ) : null}
      {data?.hasNextPage ? (
        <div style={{ textAlign: "center", marginTop: 22 }}>
          <button type="button" className="btn ghost" onClick={() => setPage((p) => p + 1)}>
            Muat Berikutnya
          </button>
        </div>
      ) : null}
    </>
  );
}

export default function KomikPage() {
  return (
    <Suspense fallback={<CardSkeletons />}>
      <KomikInner />
    </Suspense>
  );
}
