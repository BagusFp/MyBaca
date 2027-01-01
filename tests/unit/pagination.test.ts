import { describe, expect, it } from "vitest";
import { pageWindow, parseJumpPage } from "@/lib/pagination";

describe("nomor halaman katalog", () => {
  it("total kecil tampil semua", () => {
    expect(pageWindow(1, 1, false)).toEqual([1]);
    expect(pageWindow(3, 7, true)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it("total besar memakai elipsis di kedua sisi", () => {
    expect(pageWindow(1, 40, true)).toEqual([1, 2, "ellipsis", 40]);
    expect(pageWindow(10, 40, true)).toEqual([1, "ellipsis", 9, 10, 11, "ellipsis", 40]);
    expect(pageWindow(40, 40, false)).toEqual([1, "ellipsis", 39, 40]);
  });

  it("total tidak diketahui tidak mengarang halaman terakhir", () => {
    expect(pageWindow(1, null, true)).toEqual([1, 2]);
    expect(pageWindow(2, null, true)).toEqual([1, 2, 3]);
    expect(pageWindow(10, null, true)).toEqual([1, "ellipsis", 8, 9, 10, 11]);
    expect(pageWindow(10, null, false)).toEqual([1, "ellipsis", 8, 9, 10]);
  });

  it("lompat halaman menjepit ke jangkauan dan menolak masukan ngawur", () => {
    expect(parseJumpPage("12", 40)).toBe(12);
    expect(parseJumpPage("999", 40)).toBe(40);
    expect(parseJumpPage("999", null)).toBe(200);
    expect(parseJumpPage("0", 40)).toBeNull();
    expect(parseJumpPage("", 40)).toBeNull();
    expect(parseJumpPage("abc", 40)).toBeNull();
    expect(parseJumpPage("2.5", 40)).toBeNull();
    expect(parseJumpPage("-3", 40)).toBeNull();
  });
});
