"use client";

import { resetHiddenGenres, setHiddenGenres, useHiddenGenres } from "@/lib/client";
import { DEFAULT_HIDDEN_GENRES, GENRES, SENSITIVE_GENRES, genreSlug } from "@/lib/genres";

function GenreToggle({ name, hidden }: { name: string; hidden: string[] }) {
  const slug = genreSlug(name);
  const on = !hidden.includes(slug);
  return (
    <div className="setting-row">
      <span>{name}</span>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={`Genre ${name}`}
        className={`switch${on ? " on" : ""}`}
        onClick={() =>
          setHiddenGenres(on ? [...hidden, slug] : hidden.filter((s) => s !== slug))
        }
      />
    </div>
  );
}

export default function AkunPage() {
  const hidden = useHiddenGenres();
  const sensitive = new Set<string>(SENSITIVE_GENRES);
  const regular = GENRES.filter((g) => !sensitive.has(g));

  return (
    <>
      <h2 className="section-title">Pengaturan</h2>
      <div className="notice">
        MyBaca dibuka tanpa akun dan tanpa password. Bookmark, histori, progress, dan
        pengaturan genre tersimpan di perangkat ini, belum sinkron antar perangkat.
      </div>

      <h2 className="section-title" id="genre">Genre</h2>
      <p className="synopsis">
        Genre yang mati tidak muncul di Home, Populer, Update Terbaru, Rekomendasi,
        daftar genre, dan hasil pencarian. Bookmark dan histori yang sudah ada tidak
        dihapus.
      </p>

      <h3 className="setting-group">Sensitif dan 18+</h3>
      <p className="synopsis">
        Default mati: {DEFAULT_HIDDEN_GENRES.join(", ")}. Nyalakan sendiri kalau mau
        genre itu muncul lagi.
      </p>
      <div className="setting-list">
        {SENSITIVE_GENRES.map((name) => (
          <GenreToggle key={name} name={name} hidden={hidden} />
        ))}
      </div>

      <h3 className="setting-group">Genre lain</h3>
      <div className="setting-list">
        {regular.map((name) => (
          <GenreToggle key={name} name={name} hidden={hidden} />
        ))}
      </div>

      <div style={{ marginTop: 22 }}>
        <button type="button" className="btn ghost" onClick={resetHiddenGenres}>
          Reset Genre ke Default
        </button>
      </div>
    </>
  );
}
