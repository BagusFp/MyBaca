"use client";

import Link from "next/link";
import { Suspense, useEffect, useRef, useState, type FormEvent, type PointerEvent, type ReactNode } from "react";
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

function GenreScroller({ activeSlug, children }: { activeSlug: string | null; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef<{ startX: number; startScroll: number; moved: boolean } | null>(null);
  const suppressClick = useRef(false);
  const [canLeft, setCanLeft] = useState(false);
  const [canRight, setCanRight] = useState(false);

  function updateArrows() {
    const el = ref.current;
    if (!el) return;
    setCanLeft(el.scrollLeft > 4);
    setCanRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    updateArrows();
    const onWheel = (event: WheelEvent) => {
      if (el.scrollWidth <= el.clientWidth) return;
      if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
      event.preventDefault();
      el.scrollLeft += event.deltaY;
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("resize", updateArrows);
    return () => {
      el.removeEventListener("wheel", onWheel);
      window.removeEventListener("resize", updateArrows);
    };
  }, [children]);

  useEffect(() => {
    const el = ref.current;
    if (!el || !activeSlug) return;
    el.querySelector<HTMLElement>(`[data-genre-slug="${activeSlug}"]`)?.scrollIntoView({
      block: "nearest",
      inline: "center",
    });
    updateArrows();
  }, [activeSlug]);

  function scrollByPage(direction: 1 | -1) {
    const el = ref.current;
    if (!el) return;
    el.scrollBy({ left: direction * Math.max(240, el.clientWidth * 0.8), behavior: "smooth" });
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== "mouse") return;
    const el = ref.current;
    if (!el) return;
    drag.current = { startX: event.clientX, startScroll: el.scrollLeft, moved: false };
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const el = ref.current;
    const state = drag.current;
    if (!el || !state || event.pointerType !== "mouse") return;
    const dx = event.clientX - state.startX;
    if (Math.abs(dx) > 6) state.moved = true;
    if (state.moved) el.scrollLeft = state.startScroll - dx;
  }

  function endDrag() {
    if (drag.current?.moved) suppressClick.current = true;
    drag.current = null;
    updateArrows();
  }

  return (
    <div className="genre-scroll-wrap">
      <button
        type="button"
        className="genre-arrow"
        aria-label="Geser genre ke kiri"
        disabled={!canLeft}
        onClick={() => scrollByPage(-1)}
      >
        ‹
      </button>
      <div
        ref={ref}
        className="filter-row genre-scroll"
        aria-label="Filter genre"
        data-testid="genre-scroll"
        onScroll={updateArrows}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerLeave={endDrag}
        onClickCapture={(event) => {
          if (suppressClick.current) {
            event.preventDefault();
            event.stopPropagation();
            suppressClick.current = false;
          }
        }}
      >
        {children}
      </div>
      <button
        type="button"
        className="genre-arrow"
        aria-label="Geser genre ke kanan"
        disabled={!canRight}
        onClick={() => scrollByPage(1)}
      >
        ›
      </button>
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
          <GenreScroller activeSlug={activeGenre}>
            <button
              type="button"
              className={`chip${activeGenre === null ? " active" : ""}`}
              onClick={() => navigate({ genre: null, page: 1 })}
            >
              Semua Genre
            </button>
            {GENRES.filter((g) => !hidden.includes(genreSlug(g))).map((g) => {
              const slug = genreSlug(g);
              return (
                <button
                  key={slug}
                  type="button"
                  data-genre-slug={slug}
                  className={`chip${activeGenre === slug ? " active" : ""}`}
                  onClick={() => navigate({ genre: slug, page: 1 })}
                >
                  {g}
                </button>
              );
            })}
          </GenreScroller>
          <div className="filter-row">
            <Link href="/akun#genre" className="chip">Sensitive Content</Link>
          </div>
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
