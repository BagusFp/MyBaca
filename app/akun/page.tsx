"use client";

import { setSensitiveContent, useSensitiveContent } from "@/lib/client";

export default function AkunPage() {
  const sensitiveOn = useSensitiveContent();

  return (
    <>
      <h2 className="section-title">Pengaturan</h2>
      <div className="notice">
        MyBaca dibuka tanpa akun dan tanpa password. Bookmark, histori, progress, dan
        pengaturan tersimpan di perangkat ini, belum sinkron antar perangkat.
      </div>

      <h2 className="section-title" id="genre">Konten</h2>
      <div className="setting-list">
        <div className="setting-row">
          <span>Sensitive Content</span>
          <button
            type="button"
            role="switch"
            aria-checked={sensitiveOn}
            aria-label="Sensitive Content"
            className={`switch${sensitiveOn ? " on" : ""}`}
            onClick={() => setSensitiveContent(!sensitiveOn)}
          />
        </div>
      </div>
      <p className="synopsis">
        Mati secara default. Saat mati, judul bergenre sensitif dan 18+ seperti Yaoi,
        Yuri, Ecchi, Mature, dan Adult tidak muncul di Home, Populer, Update Terbaru,
        Rekomendasi, daftar genre, dan hasil pencarian. Bookmark dan histori yang sudah
        ada tidak dihapus.
      </p>
    </>
  );
}
