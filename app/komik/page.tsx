"use client";

import Link from "next/link";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import ComicCard, { CardSkeletons, Reveal } from "@/components/ComicCard";
import { useCachedFetch, useHiddenGenres } from "@/lib/client";
import { GENRES, filterByGenre, genreSlug } from "@/lib/genres";
import type { CatalogResponse } from "@/lib/types";

function KomikInner() {
  const params = useSearchParams();
  const q = params.get("q") ?? "";
  const [genre, setGenre] = useState<string | null>(null);
  const [type, setType] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const hidden = useHiddenGenres();
  const hide = hidden.join(",");
  const activeGenre = genre && hidden.includes(genre) ? null : genre;

  const kind = q ? "search" : activeGenre ? "genre" : type ? "type" : "latest";
  const value = q || activeGenre || type || "";
  const full = useCachedFetch<CatalogResponse>(
    `catalog:${kind}:${value}:${page}:${hide}`,
    `/api/catalog?kind=${kind}&value=${encodeURIComponent(value)}&page=${page}&hide=${encodeURIComponent(hide)}`,
  );
  const primary = useCachedFetch<CatalogResponse>(
    q ? `catalog:search-primary:${value}:${hide}` : "catalog:none",
    q
      ? `/api/catalog?kind=search&value=${encodeURIComponent(value)}&stage=primary&hide=${encodeURIComponent(hide)}`
      : "/api/catalog?kind=latest",
  );
  const rawData = full.data ?? (q ? primary.data : null);
  const data = rawData ? { ...rawData, items: filterByGenre(rawData.items, new Set(hidden)) } : null;
  const error = full.error;
  const loading = !data && full.loading;
  const refreshing = full.refreshing;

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
              className={`chip${activeGenre === null ? " active" : ""}`}
              onClick={() => {
                setGenre(null);
                setPage(1);
              }}
            >
              Semua Genre
            </button>
            {GENRES.filter((g) => !hidden.includes(genreSlug(g))).map((g) => {
              const slug = genreSlug(g);
              return (
                <button
                  key={slug}
                  type="button"
                  className={`chip${activeGenre === slug ? " active" : ""}`}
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
          <div className="filter-row">
            <Link href="/akun#genre" className="chip">Sensitive Content</Link>
          </div>
        </>
      ) : null}
      {loading ? <CardSkeletons /> : null}
      {error && !data ? <div className="notice">{error}</div> : null}
      {data && data.items.length === 0 ? <div className="notice">Tidak ada komik yang cocok.</div> : null}
      {data ? (
        <div className="card-list">
          {data.items.map((item, i) => (
            <Reveal key={`${item.source ?? "bacakomik"}:${item.slug}`} index={i}>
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
