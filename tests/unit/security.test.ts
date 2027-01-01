import { describe, expect, it, beforeEach } from "vitest";
import { createHmac } from "node:crypto";
import { isPrivateHost, isSafeImageUrl, signImageUrl, verifyImageToken } from "@/lib/security";
import {
  cleanQuery,
  isChapterOfComic,
  isValidChapterSlug,
  isValidGenre,
  isValidSlug,
  parseChapterNumber,
  parsePage,
} from "@/lib/validation";

beforeEach(() => {
  process.env.MYBACA_IMAGE_SECRET = "test-secret-yang-cukup-panjang-123456";
});

describe("token gambar anti-SSRF", () => {
  it("menandatangani dan memverifikasi URL gambar publik", () => {
    const url = "https://i2.wp.com/bacakomik.cx/cover.jpg?resize=146,208";
    const token = signImageUrl(url);
    expect(token).toBeTruthy();
    expect(verifyImageToken(token)).toBe(url);
  });
  it("menolak token palsu", () => {
    expect(verifyImageToken("AAAA.9999999999.deadbeef")).toBeNull();
    expect(verifyImageToken(null)).toBeNull();
  });
  it("menolak host internal walau token ditandatangani benar", () => {
    const secret = process.env.MYBACA_IMAGE_SECRET!;
    const url = "https://127.0.0.1/admin";
    const payload = `${Buffer.from(url).toString("base64url")}.9999999999`;
    const sig = createHmac("sha256", secret).update(`img.${payload}`).digest("hex");
    expect(verifyImageToken(`${payload}.${sig}`)).toBeNull();
    expect(signImageUrl(url)).toBeNull();
  });
  it("menolak http, port aneh, kredensial, dan IP privat", () => {
    expect(isSafeImageUrl("http://example.com/a.jpg")).toBe(false);
    expect(isSafeImageUrl("https://example.com:8443/a.jpg")).toBe(false);
    expect(isSafeImageUrl("https://user:pass@example.com/a.jpg")).toBe(false);
    expect(isSafeImageUrl("https://192.168.1.1/a.jpg")).toBe(false);
    expect(isSafeImageUrl("https://10.0.0.5/a.jpg")).toBe(false);
    expect(isSafeImageUrl("https://169.254.169.254/latest/meta-data")).toBe(false);
    expect(isSafeImageUrl("https://localhost/a.jpg")).toBe(false);
    expect(isSafeImageUrl("https://i2.wp.com/a.jpg")).toBe(true);
  });
  it("mengenali host privat", () => {
    expect(isPrivateHost("172.16.0.1")).toBe(true);
    expect(isPrivateHost("::1")).toBe(true);
    expect(isPrivateHost("2130706433")).toBe(true);
    expect(isPrivateHost("i2.wp.com")).toBe(false);
  });
});

describe("validasi input", () => {
  it("slug", () => {
    expect(isValidSlug("solo-leveling")).toBe(true);
    expect(isValidSlug("../etc/passwd")).toBe(false);
    expect(isValidSlug("Solo Leveling")).toBe(false);
    expect(isValidChapterSlug("solo-leveling-chapter-10")).toBe(true);
    expect(parseChapterNumber("x-chapter-120-5")).toBe(120.5);
    expect(parseChapterNumber("solo-leveling-chapter-179-end")).toBe(179);
  });
  it("chapter judul berawalan angka tetap sah", () => {
    // Pola BacaKomik: slug judul "883432-eleceed", chapter "eleceed-chapter-426".
    expect(isChapterOfComic("883432-eleceed", "eleceed-chapter-426")).toBe(true);
    expect(
      isChapterOfComic("478804-omniscient-readers-viewpoint", "omniscient-readers-viewpoint-chapter-321"),
    ).toBe(true);
    expect(isChapterOfComic("solo-leveling", "solo-leveling-chapter-179-end")).toBe(true);
    expect(isChapterOfComic("883432-eleceed", "883432-eleceed-chapter-426")).toBe(true);
    // Chapter judul lain tetap ditolak.
    expect(isChapterOfComic("883432-eleceed", "solo-leveling-chapter-10")).toBe(false);
    expect(isChapterOfComic("eleceed", "eleceedx-chapter-1")).toBe(false);
    // Slug katalog pendek, slug chapter memakai subjudul lengkap.
    expect(
      isChapterOfComic(
        "shangri-la-frontier",
        "shangri-la-frontier-kusoge-hunter-kamige-ni-idoman-to-su-chapter-291",
      ),
    ).toBe(true);
    expect(isChapterOfComic("../etc", "eleceed-chapter-1")).toBe(false);
  });
  it("query, genre, page, next", () => {
    expect(cleanQuery("  evil   dragon ")).toBe("evil dragon");
    expect(cleanQuery("<script>")).toBeNull();
    expect(isValidGenre("historical")).toBe(true);
    expect(isValidGenre("2026")).toBe(false);
    expect(parsePage("2")).toBe(2);
    expect(parsePage("0")).toBeNull();
    expect(parsePage("abc")).toBeNull();
  });
});
