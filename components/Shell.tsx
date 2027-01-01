"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { setLenis, smoothScrollTop } from "@/lib/client";

const NAV = [
  { href: "/", label: "Home", icon: "⌂" },
  { href: "/komik", label: "Komik", icon: "▦" },
  { href: "/library", label: "Library", icon: "⧉" },
  { href: "/komentar", label: "Komentar", icon: "💬" },
  { href: "/akun", label: "Akun", icon: "◉" },
];

export default function Shell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [shrunk, setShrunk] = useState(false);
  const [showTop, setShowTop] = useState(false);
  const [query, setQuery] = useState("");
  const isReader = pathname.startsWith("/baca/");
  const ticking = useRef(false);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 3 || pathname !== "/komik") return;
    const t = setTimeout(() => router.replace(`/komik?q=${encodeURIComponent(q)}`), 450);
    return () => clearTimeout(t);
  }, [query, pathname, router]);

  useEffect(() => {
    const onScroll = () => {
      if (ticking.current) return;
      ticking.current = true;
      requestAnimationFrame(() => {
        setShrunk(window.scrollY > 28);
        setShowTop(window.scrollY > 900);
        ticking.current = false;
      });
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [pathname]);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    let lenis: { raf: (t: number) => void; destroy: () => void; scrollTo: (t: number, o?: object) => void } | null = null;
    let cancelled = false;
    import("lenis").then(({ default: Lenis }) => {
      if (cancelled) return;
      lenis = new Lenis({ smoothWheel: true, syncTouch: false, lerp: 0.12 });
      setLenis(lenis);
      const loop = (time: number) => {
        lenis?.raf(time);
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
    }).catch(() => {});
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      lenis?.destroy();
      setLenis(null);
    };
  }, []);

  if (isReader) {
    return (
      <>
        {children}
        <button
          type="button"
          aria-label="Kembali ke atas"
          className={`back-top${showTop ? " show" : ""}`}
          onClick={smoothScrollTop}
        >
          ↑
        </button>
      </>
    );
  }

  return (
    <div className="shell">
      <header className={`header${shrunk ? " shrunk" : ""}`} data-testid="app-header">
        <Link href="/" className="logo" aria-label="MyBaca">
          <span className="my">My</span>
          <span className="baca">Baca</span>
        </Link>
        <form
          className="search"
          onSubmit={(e) => {
            e.preventDefault();
            const q = query.trim();
            if (q) router.push(`/komik?q=${encodeURIComponent(q)}`);
          }}
        >
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari komik"
            aria-label="Cari komik"
            enterKeyHint="search"
          />
        </form>
      </header>
      <main>{children}</main>
      <button
        type="button"
        aria-label="Kembali ke atas"
        className={`back-top${showTop ? " show" : ""}`}
        onClick={smoothScrollTop}
      >
        ↑
      </button>
      <nav className="bottom-nav" aria-label="Navigasi utama">
        {NAV.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className={pathname === item.href ? "active" : ""}
            aria-current={pathname === item.href ? "page" : undefined}
          >
            <span aria-hidden style={{ fontSize: 21, lineHeight: 1 }}>{item.icon}</span>
            {item.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
