"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { ComicItem } from "@/lib/types";
import { cleanCover, prefetchDetail } from "@/lib/client";

export function Reveal({ children, index = 0 }: { children: React.ReactNode; index?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      queueMicrotask(() => setInView(true));
      return;
    }
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setInView(true);
          obs.disconnect();
        }
      },
      { rootMargin: "80px" },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);
  return (
    <div ref={ref} className={`reveal${inView ? " in" : ""}`} style={{ transitionDelay: `${Math.min(index, 6) * 40}ms` }}>
      {children}
    </div>
  );
}

const FolderIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M3 5a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /></svg>
);
const DocIcon = () => (
  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><path d="M6 2h8l4 4v16H6z" /><path d="M14 2v4h4" /></svg>
);
const ClockIcon = () => (
  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
);

export function CoverPlaceholder({ title }: { title: string }) {
  const initials = title.replace(/[^A-Za-z0-9 ]/g, "").split(" ").filter(Boolean).slice(0, 2)
    .map((w) => w[0].toUpperCase()).join("") || "MB";
  return (
    <div className="cover-placeholder" aria-hidden>
      <span>{initials}</span>
      <small>MyBaca</small>
    </div>
  );
}

export default function ComicCard({
  item,
  progress,
  newCount,
}: {
  item: ComicItem;
  progress?: number;
  newCount?: number;
}) {
  return (
    <Link
      href={`/komik/${item.slug}`}
      className="card"
      onPointerDown={() => prefetchDetail(item.slug)}
      data-testid="comic-card"
    >
      <div className="card-cover">
        {cleanCover(item.cover) ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={cleanCover(item.cover) ?? undefined} alt="" loading="lazy" />
        ) : (
          <CoverPlaceholder title={item.title} />
        )}
        {item.rating ? <span className="rating-badge">★ {item.rating}</span> : null}
        {newCount && newCount > 0 ? <span className="new-badge">Baru +{newCount}</span> : null}
      </div>
      <div className="card-body">
        <div className="card-title">{item.title}</div>
        {item.source && item.source !== "bacakomik" ? (
          <div className="meta"><FolderIcon />Sumber {item.source}</div>
        ) : null}
        {item.type ? (
          <div className="meta"><FolderIcon />{item.type}</div>
        ) : null}
        {item.chapter ? (
          <div className="meta"><DocIcon />{item.chapter}</div>
        ) : null}
        {item.date ? (
          <div className="meta"><ClockIcon />{item.date}</div>
        ) : null}
        {item.genres.length > 0 ? (
          <div className="chips">
            {item.genres.slice(0, 3).map((g) => (
              <span key={g} className="chip">{g}</span>
            ))}
          </div>
        ) : null}
        {progress !== undefined ? (
          <div className="progress-track" role="progressbar" aria-valuenow={Math.round(progress * 100)} aria-valuemin={0} aria-valuemax={100}>
            <div className="progress-fill" style={{ width: `${Math.round(progress * 100)}%` }} />
          </div>
        ) : null}
      </div>
    </Link>
  );
}

export function CardSkeletons({ count = 4 }: { count?: number }) {
  return (
    <div className="card-list" aria-label="Memuat">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="skeleton" />
      ))}
    </div>
  );
}
