import { describe, expect, it } from "vitest";
import { parseBacaKomikCatalog } from "@/lib/bacakomik-catalog";

const card = `
<div class="animepost"><div class="animposx">
<a href="https://bacakomik.cx/komik/mumumu/" title="Komik Mumumu">
<span class="typeflag Manhwa"></span>
<img data-lazy-src="https://i2.wp.com/bacakomik.cx/mumumu.jpg?resize=146,208"/>
<div class="tt"> <h4>Mumumu &amp; Teman</h4></div></a>
<div class="adds"><div class="rating"><i>7.50</i></div></div>
</div></div>
<div class="animepost"><div class="animposx">
<a href="https://bacakomik.cx/komik/became-the-patron-of-villains/">
<span class="typeflag Manhwa"></span>
<img data-lazy-src="https://i2.wp.com/bacakomik.cx/patron.jpg?resize=146,208"/>
<div class="tt"> <h4>Became The Patron Of Villains</h4></div></a>
<div class="adds"><div class="lsch"><a href="https://bacakomik.cx/became-the-patron-of-villains-chapter-68/">Ch. 68</a>
<span class="datech">34 menit lalu</span></div></div>
</div></div>`;

describe("parser katalog BacaKomik", () => {
  it("membaca kartu, total dari Laman, dan halaman berikutnya", () => {
    const html = `<title>Komik Genre Historical - Laman 2 dari 10 - BacaKomik</title>${card}
      <div class="pagination"><a class="page-numbers" href="https://bacakomik.cx/genres/historical/">1</a>
      <span aria-current="page" class="page-numbers current">2</span>
      <a class="page-numbers" href="https://bacakomik.cx/genres/historical/page/10/">10</a>
      <a class="next page-numbers" href="https://bacakomik.cx/genres/historical/page/3/">Berikutnya</a></div>`;
    const out = parseBacaKomikCatalog(html, 2, ["Historical"]);
    expect(out.totalPages).toBe(10);
    expect(out.hasNextPage).toBe(true);
    expect(out.items).toHaveLength(2);
    expect(out.items[0]).toMatchObject({
      title: "Mumumu & Teman",
      slug: "mumumu",
      type: "Manhwa",
      rating: "7.50",
      genres: ["Historical"],
    });
    expect(out.items[1]).toMatchObject({ chapter: "Chapter 68", chapterNumber: 68, date: "34 menit lalu" });
  });

  it("halaman terakhir totalnya halaman saat ini dan tidak ada berikutnya", () => {
    const html = `${card}<div class="pagination">
      <a class="prev page-numbers" href="https://bacakomik.cx/komik-terbaru/page/157/">Sebelumnya</a>
      <a class="page-numbers" href="https://bacakomik.cx/komik-terbaru/">1</a>
      <a class="page-numbers" href="https://bacakomik.cx/komik-terbaru/page/157/">157</a>
      <span aria-current="page" class="page-numbers current">158</span></div>`;
    const out = parseBacaKomikCatalog(html, 158);
    expect(out.totalPages).toBe(158);
    expect(out.hasNextPage).toBe(false);
  });

  it("halaman kosong di luar jangkauan tidak mengarang total", () => {
    const out = parseBacaKomikCatalog("<title>Komik Terbaru</title><p>kosong</p>", 159);
    expect(out.items).toEqual([]);
    expect(out.totalPages).toBeNull();
    expect(out.hasNextPage).toBe(false);
  });
});
