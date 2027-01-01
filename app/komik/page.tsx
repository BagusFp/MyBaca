"use client";

import Link from "next/link";
import { Suspense, useState, type FormEvent } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import ComicCard, { CardSkeletons, Reveal } from "@/components/ComicCard";
import { smoothScrollTop, useCachedFetch, useHiddenGenres } from "@/lib/client";
import { GENRES, GENRE_SLUGS, TYPES, filterByGenre, genreSlug } from "@/lib/genres";
import { pageWindow, parseJumpPage } from "@/lib/pagination";
import type { CatalogResponse } from "@/lib/types";

function Pagination({
  page,
  totalPages,
  hasNextPage,
  onPage,
}: {
  page: number;
  totalPages: number | null;
  hasNextPage: boolean;
  onPage: (page: number) => void;
}) {
  const [jump, setJump] = useState("");
  const [jumpError, setJumpError] = useState<string | null>(null);
  const tokens = pageWindow(page, totalPages, hasNextPage);

  function submitJump(event: FormEvent) {
    event.preventDefault();
    const target = parseJumpPage(jump, totalPages);
    if (target === null) {
      setJumpError("Isi nomor halaman yang benar.");
      return;
    }
    setJumpError(null);
    setJump("");
    onPage(target);
  }

  return (
    <nav className="pagination" aria-label="Halaman daftar komik">
      <p className="pagination-info" aria-live="polite">
        Halaman {page}
        {totalPages ? ` dari ${totalPages}` : ""}
      </p>
      <div className="pagination-row">
        <button
          type="button"
          className="btn ghost pagination-nav"
          disabled={page <= 1}
          onClick={() => onPage(page - 1)}
        >
          Sebelumnya
        </button>
        {tokens.map((token, index) =>
          token === "ellipsis" ? (
            <span key={`ellipsis-${index}`} className="pagination-ellipsis" aria-hidden="true">
              …
            </span>
          ) : (
            <button
              key={token}
              type="button"
              className={`pagination-page${token === page ? " active" : ""}`}
              aria-label={`Halaman ${token}`}
              aria-current={token === page ? "page" : undefined}
              onClick={() => onPage(token)}
            >
              {token}
            </button>
          ),
        )}
        <button
          type="button"
          className="btn ghost pagination-nav"
          disabled={!hasNextPage || (totalPages !== null && page >= totalPages)}
          onClick={() => onPage(page + 1)}
        >
          Berikutnya
        </button>
      </div>
      <form className="pagination-jump" onSubmit={submitJump}>
        <label htmlFor="lompat-halaman">Lompat ke halaman</label>
        <input
          id="lompat-halaman"
          inputMode="numeric"
          pattern="[0-9]*"
          value={jump}
          onChange={(event) => setJump(event.target.value)}
          placeholder={totalPages ? `1-${totalPages}` : "Nomor"}
        />
        <button type="submit" className="btn ghost">
          Lompat
        </button>
      </form>
      {jumpError ? <p className="pagination-error">{jumpError}</p> : null}
    </nav>
  );
}

const PRIMARY_GENRES = [
  "Action", "Adventure", "Comedy", "Drama", "Fantasy", "Historical",
  "Horror", "Isekai", "Martial Arts", "Mystery", "Psychological",
  "Reincarnation", "Romance", "School Life", "Sci-fi", "Seinen",
  "Shounen", "Slice of Life", "Supernatural", "Thriller",
] as const;

function GenreGrid({
  activeSlug,
  hidden,
  onSelect,
}: {
  activeSlug: string | null;
  hidden: string[];
  onSelect: (slug: string | null) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const visibleGenres = GENRES.filter((g) => !hidden.includes(genreSlug(g)));
  const primary = PRIMARY_GENRES.filter((g) => visibleGenres.includes(g));
  const rest = visibleGenres.filter((g) => !(PRIMARY_GENRES as readonly string[]).includes(g));
  const ordered = [...primary, ...rest];
  const activeName = activeSlug
    ? visibleGenres.find((g) => genreSlug(g) === activeSlug) ?? null
    : null;
  // Ringkas: genre utama saja. Genre aktif yang jarang tetap tampil di depan
  // sisanya supaya membuka URL langsung tidak kehilangan penanda aktif.
  const collapsed = activeName && !primary.includes(activeName as (typeof PRIMARY_GENRES)[number])
    ? [...primary, activeName]
    : primary;
  const shown = expanded ? ordered : collapsed;

  function choose(slug: string | null) {
    onSelect(slug);
    setExpanded(false);
  }

  return (
    <div className="genre-grid-wrap">
      <div className="genre-grid" aria-label="Filter genre" data-testid="genre-grid">
        <button
          type="button"
          className={`chip${activeSlug === null ? " active" : ""}`}
          onClick={() => choose(null)}
        >
          Semua Genre
        </button>
        {shown.map((g, index) => {
          const slug = genreSlug(g);
          const latePrimary = !expanded && index >= 8 && slug !== activeSlug;
          return (
            <button
              key={slug}
              type="button"
              data-genre-slug={slug}
              className={`chip${activeSlug === slug ? " active" : ""}${latePrimary ? " genre-primary-late" : ""}`}
              onClick={() => choose(slug)}
            >
              {g}
            </button>
          );
        })}
      </div>
      <div className="genre-grid-actions">
        <button
          type="button"
          className="chip genre-toggle"
          aria-expanded={expanded}
          onClick={() => setExpanded((value) => !value)}
        >
          {expanded ? "Tutup Genre" : "Lihat Semua Genre"}
        </button>
        <Link href="/akun#genre" className="chip">Sensitive Content</Link>
      </div>
    </div>
  );
}

function KomikInner() {
  const params = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const q = params.get("q") ?? "";
  const genreParam = params.get("genre");
  const typeParam = params.get("type");
  const pageParam = Number(params.get("page") ?? "1");
  const page = Number.isInteger(pageParam) && pageParam >= 1 && pageParam <= 200 ? pageParam : 1;
  const hidden = useHiddenGenres();
  const hide = hidden.join(",");
  const genre = genreParam && GENRE_SLUGS.has(genreParam) ? genreParam : null;
  const type = typeParam && (TYPES as readonly string[]).includes(typeParam) ? typeParam : null;
  const activeGenre = genre && hidden.includes(genre) ? null : genre;
  const activeType = type;

  const kind = q ? "search" : activeGenre ? "genre" : activeType ? "type" : "latest";
  const value = q || activeGenre || activeType || "";
  const typeQs = kind === "genre" && activeType ? `&type=${activeType}` : "";
  const full = useCachedFetch<CatalogResponse>(
    `catalog:${kind}:${value}:${activeType ?? ""}:${page}:${hide}`,
    `/api/catalog?kind=${kind}&value=${encodeURIComponent(value)}&page=${page}${typeQs}&hide=${encodeURIComponent(hide)}`,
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
  const totalPages = data?.totalPages ?? null;
  const hasNextPage = Boolean(data?.hasNextPage) && (totalPages === null || page < totalPages);

  function navigate(next: { genre?: string | null; type?: string | null; page?: number }) {
    const nextGenre = next.genre !== undefined ? next.genre : activeGenre;
    const nextType = next.type !== undefined ? next.type : activeType;
    const nextPage = next.page ?? 1;
    const search = new URLSearchParams();
    if (nextGenre) search.set("genre", nextGenre);
    if (nextType) search.set("type", nextType);
    if (nextPage > 1) search.set("page", String(nextPage));
    const qs = search.toString();
    router.push(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  function goToPage(nextPage: number) {
    if (nextPage === page) return;
    navigate({ page: nextPage });
    window.setTimeout(smoothScrollTop, 50);
  }

  return (
    <>
      <h2 className="section-title">
        {q ? `Hasil untuk “${q}”` : "Komik"}{" "}
        {refreshing && data ? <span className="refresh-dot" aria-label="Memperbarui" /> : null}
      </h2>
      {!q ? (
        <>
          <p className="filter-label">Tipe</p>
          <div className="filter-row" aria-label="Filter tipe">
            {[null, "manhwa", "manhua", "manga"].map((t) => (
              <button
                key={t ?? "semua"}
                type="button"
                className={`chip${activeType === t ? " active" : ""}`}
                onClick={() => navigate({ type: t, page: 1 })}
              >
                {t ? t[0].toUpperCase() + t.slice(1) : "Semua Tipe"}
              </button>
            ))}
          </div>
          <p className="filter-label">Genre</p>
          <GenreGrid
            activeSlug={activeGenre}
            hidden={hidden}
            onSelect={(slug) => navigate({ genre: slug, page: 1 })}
          />
        </>
      ) : null}
      {loading ? <CardSkeletons /> : null}
      {error && !data ? <div className="notice">{error}</div> : null}
      {data && data.items.length === 0 ? (
        <div className="notice">
          {page > 1
            ? `Halaman ${page} kosong. Coba halaman sebelumnya${totalPages ? ` atau halaman terakhir ${totalPages}` : ""}.`
            : "Tidak ada komik yang cocok."}
        </div>
      ) : null}
      {data ? (
        <div className="card-list">
          {data.items.map((item, i) => (
            <Reveal key={`${item.source ?? "bacakomik"}:${item.slug}`} index={i}>
              <ComicCard item={item} />
            </Reveal>
          ))}
        </div>
      ) : null}
      {!q && data && (page > 1 || hasNextPage || (totalPages !== null && totalPages > 1)) ? (
        <Pagination page={page} totalPages={totalPages} hasNextPage={hasNextPage} onPage={goToPage} />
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
