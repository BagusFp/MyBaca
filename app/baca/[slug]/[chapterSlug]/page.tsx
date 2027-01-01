"use client";

import Link from "next/link";
import { Suspense, use, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { saveHistory, smoothScrollBy, useCachedFetch } from "@/lib/client";
import type { ChapterData, ComicDetail } from "@/lib/types";

type TapDistance = "off" | "small" | "medium" | "large";
const TAP_RATIO: Record<Exclude<TapDistance, "off">, number> = { small: 0.5, medium: 0.7, large: 0.9 };

function loadSetting<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function ReaderInner({ slug, chapterSlug }: { slug: string; chapterSlug: string }) {
  const source = useSearchParams().get("source") ?? "bacakomik";
  const router = useRouter();
  const detailQ = useCachedFetch<ComicDetail>(`detail:${source}:${slug}`, `/api/detail/${slug}?source=${source}`);
  const chapterQ = useCachedFetch<ChapterData>(
    `chapter:${source}:${chapterSlug}`,
    `/api/chapter/${slug}/${chapterSlug}?source=${source}`,
  );
  const detail = detailQ.data;
  const chapter = chapterQ.data;

  const [toolbar, setToolbar] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [tapDistance, setTapDistance] = useState<TapDistance>("medium");
  const [autoNext, setAutoNext] = useState(true);
  const [progress, setProgress] = useState(0);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [showHint, setShowHint] = useState(false);
  const pointer = useRef<{ x: number; y: number; t: number } | null>(null);
  const reachedEnd = useRef(false);
  const cancelledFor = useRef<string | null>(null);

  const chapters = useMemo(() => detail?.chapters ?? [], [detail]);
  const index = chapters.findIndex((c) => c.chapterSlug === chapterSlug);
  const next = index > 0 ? chapters[index - 1] : null;
  const prev = index >= 0 && index < chapters.length - 1 ? chapters[index + 1] : null;
  const isLatest = index === 0;

  useEffect(() => {
    queueMicrotask(() => {
      setTapDistance(loadSetting<TapDistance>("mybaca:tap-distance", "medium"));
      setAutoNext(loadSetting<boolean>("mybaca:auto-next", true));
      setShowHint(!localStorage.getItem("mybaca:tap-hint-seen"));
      setCountdown(null);
    });
    window.scrollTo(0, 0);
    reachedEnd.current = false;
  }, [chapterSlug]);

  useEffect(() => {
    localStorage.setItem("mybaca:tap-distance", JSON.stringify(tapDistance));
  }, [tapDistance]);
  useEffect(() => {
    localStorage.setItem("mybaca:auto-next", JSON.stringify(autoNext));
    if (!autoNext) queueMicrotask(() => setCountdown(null));
  }, [autoNext]);

  const goNext = useCallback(() => {
    if (next) router.push(`/baca/${slug}/${next.chapterSlug}?source=${source}`);
  }, [next, router, slug, source]);

  useEffect(() => {
    let ticking = false;
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        const max = document.documentElement.scrollHeight - window.innerHeight;
        const p = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
        setProgress(p);
        if (p > 0.9 && window.scrollY > 200) reachedEnd.current = true;
        if (p < 0.82) {
          reachedEnd.current = false;
          setCountdown(null);
        }
        ticking = false;
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener("scroll", onScroll);
  }, [chapterSlug, chapter]);

  useEffect(() => {
    if (!detail || !chapter) return;
    const t = setTimeout(() => {
      saveHistory({
        slug,
        source: detail.source,
        title: detail.title,
        cover: detail.cover,
        chapterSlug,
        chapterNumber: chapter.number,
        progress,
        updatedAt: Date.now(),
      });
    }, 600);
    return () => clearTimeout(t);
  }, [detail, chapter, slug, chapterSlug, progress]);

  // Auto Next saat benar-benar sampai ujung.
  useEffect(() => {
    if (!autoNext || !next || settingsOpen) return;
    if (progress < 0.985 || !reachedEnd.current) return;
    if (cancelledFor.current === chapterSlug) return;
    if (countdown !== null) return;
    queueMicrotask(() => setCountdown(3));
  }, [progress, autoNext, next, settingsOpen, chapterSlug, countdown]);

  useEffect(() => {
    if (countdown === null) return;
    if (countdown <= 0) {
      queueMicrotask(() => {
        setCountdown(null);
        goNext();
      });
      return;
    }
    const t = setTimeout(() => setCountdown((c) => (c === null ? null : c - 1)), 1000);
    return () => clearTimeout(t);
  }, [countdown, goNext]);

  // Prefetch chapter berikutnya + 4 gambar pertama saat idle.
  useEffect(() => {
    if (!next || !chapter) return;
    const idle = window.requestIdleCallback
      ? window.requestIdleCallback.bind(window)
      : (cb: () => void) => window.setTimeout(cb, 1200);
    const id = idle(() => {
      fetch(`/api/chapter/${slug}/${next.chapterSlug}?source=${source}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((json: ChapterData | null) => {
          try {
            if (json) localStorage.setItem(`mybaca:cache:chapter:${source}:${next.chapterSlug}`, JSON.stringify(json));
          } catch {}
          json?.images.slice(0, 4).forEach((src) => {
            const im = new Image();
            im.src = src;
          });
        })
        .catch(() => {});
    });
    return () => {
      if (window.cancelIdleCallback) window.cancelIdleCallback(id as number);
    };
  }, [next, chapter, slug, source]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowDown" || e.key === "PageDown") {
        e.preventDefault();
        if (tapDistance !== "off") smoothScrollBy(window.innerHeight * TAP_RATIO[tapDistance]);
      }
      if (e.key === "ArrowUp" || e.key === "PageUp") {
        e.preventDefault();
        if (tapDistance !== "off") smoothScrollBy(-window.innerHeight * TAP_RATIO[tapDistance]);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [tapDistance]);

  if (chapterQ.loading || detailQ.loading) {
    return (
      <div className="reader" style={{ padding: 16 }}>
        <div className="skeleton" />
      </div>
    );
  }
  if (!chapter || !detail) {
    return (
      <div className="reader" style={{ padding: 16 }}>
        <div className="notice">{chapterQ.error || detailQ.error || "Chapter tidak bisa dimuat."}</div>
        <p>
          <Link className="btn ghost" href={`/komik/${slug}?source=${source}`}>Kembali ke Detail</Link>
        </p>
      </div>
    );
  }

  const onPointerDown = (e: React.PointerEvent) => {
    pointer.current = { x: e.clientX, y: e.clientY, t: Date.now() };
  };
  const onPointerUp = (e: React.PointerEvent) => {
    const start = pointer.current;
    pointer.current = null;
    if (!start) return;
    const moved = Math.hypot(e.clientX - start.x, e.clientY - start.y);
    if (moved > 12 || Date.now() - start.t > 600) return;
    if ((e.target as HTMLElement).closest("button, a, select, input")) return;
    const ratio = e.clientY / window.innerHeight;
    if (showHint) {
      setShowHint(false);
      localStorage.setItem("mybaca:tap-hint-seen", "1");
    }
    if (ratio > 2 / 3) {
      if (tapDistance !== "off") smoothScrollBy(window.innerHeight * TAP_RATIO[tapDistance]);
    } else if (ratio < 1 / 3) {
      if (tapDistance !== "off") smoothScrollBy(-window.innerHeight * TAP_RATIO[tapDistance]);
    } else {
      setToolbar((v) => !v);
      setSettingsOpen(false);
    }
  };

  return (
    <div className="reader" onPointerDown={onPointerDown} onPointerUp={onPointerUp}>
      <div className={`reader-toolbar top${toolbar ? "" : " hidden"}`}>
        <Link href={`/komik/${slug}?source=${source}`} aria-label="Kembali ke detail">←</Link>
        <span className="reader-title">{detail.title}</span>
        <span className="reader-progress">{Math.round(progress * 100)}%</span>
      </div>

      <div className="reader-pages">
        {chapter.images.map((src, i) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={src}
            src={src}
            alt={`Halaman ${i + 1}`}
            loading={i < 3 ? "eager" : "lazy"}
            fetchPriority={i < 3 ? "high" : "auto"}
            draggable={false}
          />
        ))}
      </div>

      <div className="end-marker">
        <span className="line" />
        <span>{isLatest ? "Chapter terbaru" : `Akhir Chapter ${chapter.number ?? ""}`}</span>
        {next ? (
          <Link className="btn ghost" href={`/baca/${slug}/${next.chapterSlug}?source=${source}`}>
            Chapter Berikutnya
          </Link>
        ) : null}
      </div>

      {showHint ? <div className="tap-hint">Tap bawah buat scroll</div> : null}

      {countdown !== null && next ? (
        <div className="auto-next" role="status">
          <span>Chapter berikutnya dalam {countdown}...</span>
          <button
            type="button"
            className="btn ghost"
            onClick={() => {
              cancelledFor.current = chapterSlug;
              setCountdown(null);
            }}
          >
            Batal
          </button>
          <button type="button" className="btn" onClick={goNext}>
            Sekarang
          </button>
        </div>
      ) : null}

      {settingsOpen ? (
        <div className="settings-panel" aria-label="Pengaturan reader">
          <h3>Pengaturan Reader</h3>
          <div className="row">
            <span>Auto Next</span>
            <button
              type="button"
              role="switch"
              aria-checked={autoNext}
              aria-label="Auto Next"
              className={`switch${autoNext ? " on" : ""}`}
              onClick={() => setAutoNext((v) => !v)}
            />
          </div>
          <div>
            <div style={{ marginBottom: 8 }}>Jarak tap scroll</div>
            <div className="chips">
              {(
                [
                  ["small", "Sedikit"],
                  ["medium", "Sedang"],
                  ["large", "Banyak"],
                  ["off", "Mati"],
                ] as [TapDistance, string][]
              ).map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  className={`chip${tapDistance === value ? " active" : ""}`}
                  onClick={() => setTapDistance(value)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : null}

      <div className={`reader-toolbar bottom${toolbar ? "" : " hidden"}`}>
        {prev ? (
          <Link className="btn ghost" href={`/baca/${slug}/${prev.chapterSlug}?source=${source}`}>
            ← Sebelumnya
          </Link>
        ) : (
          <button type="button" className="btn ghost" disabled>← Sebelumnya</button>
        )}
        <select
          aria-label="Pilih chapter"
          value={chapterSlug}
          onChange={(e) => router.push(`/baca/${slug}/${e.target.value}?source=${source}`)}
        >
          {chapters.map((c) => (
            <option key={c.chapterSlug} value={c.chapterSlug}>
              {c.label}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="btn ghost"
          aria-label="Pengaturan reader"
          onClick={() => setSettingsOpen((v) => !v)}
        >
          ⚙
        </button>
        {next ? (
          <Link className="btn ghost" href={`/baca/${slug}/${next.chapterSlug}?source=${source}`}>
            Berikutnya →
          </Link>
        ) : (
          <button type="button" className="btn ghost" disabled>Berikutnya →</button>
        )}
      </div>
    </div>
  );
}

export default function ReaderPage({
  params,
}: {
  params: Promise<{ slug: string; chapterSlug: string }>;
}) {
  const { slug, chapterSlug } = use(params);
  return (
    <Suspense fallback={<div className="reader" style={{ padding: 16 }}><div className="skeleton" /></div>}>
      <ReaderInner slug={slug} chapterSlug={chapterSlug} />
    </Suspense>
  );
}
