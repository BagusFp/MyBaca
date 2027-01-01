import { expect, test, type Page } from "@playwright/test";
import { createHmac } from "node:crypto";

const EVIL = "shut-up-evil-dragon-i-dont-want-to-raise-a-child-with-you-anymore";

async function openHome(page: Page) {
  await page.goto("/");
  await expect(page.getByText("Update Terbaru")).toBeVisible();
}

test("home terbuka tanpa login", async ({ page }) => {
  await openHome(page);
  await expect(page.getByText("Populer")).toBeVisible();
  await expect(page.getByText("Rekomendasi")).toBeVisible();
});

test("judul berisi script tampil sebagai teks, header keamanan ada", async ({ page }) => {
  const response = await page.goto("/");
  const headers = response?.headers() ?? {};
  expect(headers["content-security-policy"]).toContain("default-src 'self'");
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["x-frame-options"]).toBe("DENY");
  expect(headers["x-robots-tag"]).toContain("noindex");

  await openHome(page);
  await expect(page.getByText("<script>alert(1)</script> Judul Aman").first()).toBeVisible();
  const scriptCount = await page.evaluate(
    () => [...document.scripts].filter((s) => s.textContent?.includes("alert(1)")).length,
  );
  expect(scriptCount).toBe(0);
});

test("search, genre Historical, detail, bookmark, Library", async ({ page }) => {
  await openHome(page);

  await page.getByLabel("Cari komik").fill("evil dragon");
  await page.getByLabel("Cari komik").press("Enter");
  await expect(page.getByText(/Hasil untuk/)).toBeVisible();
  await expect(page.getByTestId("comic-card").first()).toContainText("Evil Dragon");

  await page.goto("/komik");
  await page.getByRole("button", { name: "Historical", exact: true }).click();
  await expect(page.getByTestId("comic-card").first()).toContainText("Serena");

  await page.goto(`/komik/${EVIL}`);
  await expect(page.getByRole("heading", { name: /Evil Dragon/ })).toBeVisible();
  await expect(page.getByText("7.13")).toBeVisible();
  await expect(page.getByText("Romance")).toBeVisible();
  await page.getByRole("button", { name: "Bookmark" }).click();
  await expect(page.getByRole("button", { name: "Tersimpan" })).toBeVisible();

  await page.getByRole("link", { name: /Library/ }).click();
  await expect(page.getByRole("heading", { name: "Bookmark" })).toBeVisible();
  await expect(page.getByTestId("comic-card").first()).toContainText("Evil Dragon");
});

test("reader tap scroll, prev/next, chapter terbaru tanpa pill", async ({ page }) => {
  await openHome(page);
  await page.goto(`/baca/${EVIL}/${EVIL}-chapter-125`);
  await expect(page.getByAltText("Halaman 1", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /Berikutnya/ })).toBeDisabled();

  const box = page.viewportSize()!;
  await page.waitForTimeout(800);
  await page.touchscreen.tap(box.width / 2, box.height * 0.72);
  await expect
    .poll(async () => page.evaluate(() => window.scrollY), { timeout: 5000 })
    .toBeGreaterThan(200);

  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect(page.getByText("Chapter terbaru")).toBeVisible();
  await expect(page.getByText(/Chapter berikutnya dalam/)).toHaveCount(0);

  await page.getByRole("link", { name: /Sebelumnya/ }).click();
  await expect(page).toHaveURL(/chapter-124/);
  await page.getByRole("link", { name: /Berikutnya/ }).first().click();
  await expect(page).toHaveURL(/chapter-125/);
});

test("chapter judul berawalan angka bisa dibaca", async ({ page }) => {
  await openHome(page);
  // Slug judul BacaKomik berawalan angka, slug chapter tanpa awalan itu.
  await page.goto("/baca/883432-eleceed/eleceed-chapter-426");
  await expect(page.getByAltText("Halaman 1", { exact: true })).toBeVisible();
  await expect(page.getByText("Chapter tidak valid.")).toHaveCount(0);

  await page.goto(
    "/baca/478804-omniscient-readers-viewpoint/omniscient-readers-viewpoint-chapter-321",
  );
  await expect(page.getByAltText("Halaman 1", { exact: true })).toBeVisible();

  const mismatch = await page.request.get("/api/chapter/883432-eleceed/solo-leveling-chapter-10");
  expect(mismatch.status()).toBe(400);
});

test("Auto Next Batal menahan, toggle mati tidak pindah", async ({ page }) => {
  await openHome(page);
  await page.goto(`/baca/${EVIL}/${EVIL}-chapter-124`);
  await expect(page.getByAltText("Halaman 1", { exact: true })).toBeVisible();
  await page.waitForTimeout(1200);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForTimeout(600);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect(page.getByText(/Chapter berikutnya dalam/)).toBeVisible();
  await page.getByRole("button", { name: "Batal" }).click();
  await page.waitForTimeout(3600);
  await expect(page).toHaveURL(/chapter-124/);

  await page.getByRole("button", { name: "Pengaturan reader" }).click();
  await page.getByRole("switch", { name: "Auto Next" }).click();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(400);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForTimeout(1200);
  await expect(page.getByText(/Chapter berikutnya dalam/)).toHaveCount(0);
  await expect(page).toHaveURL(/chapter-124/);
});

test("header mengecil saat scroll dan back-to-top jalan", async ({ page }) => {
  await openHome(page);
  const header = page.getByTestId("app-header");
  await expect(header).not.toHaveClass(/shrunk/);
  await expect(page.getByTestId("comic-card").first()).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect(header).toHaveClass(/shrunk/);
  const top = page.getByRole("button", { name: "Kembali ke atas" });
  await expect(top).toHaveClass(/show/);
  await top.click({ force: true });
  await page.waitForTimeout(1000);
  const y = await page.evaluate(() => window.scrollY);
  expect(y).toBeLessThan(80);
});

test("proxy gambar menolak token palsu dan host internal", async ({ page, request }) => {
  await openHome(page);
  const fake = await page.request.get("/api/image?t=AAAA.9999999999.deadbeef");
  expect(fake.status()).toBe(403);

  const secret = "test-secret-yang-cukup-panjang-123456";
  const url = "https://127.0.0.1/admin";
  const payload = `${Buffer.from(url).toString("base64url")}.9999999999`;
  const sig = createHmac("sha256", secret).update(`img.${payload}`).digest("hex");
  const internal = await page.request.get(`/api/image?t=${encodeURIComponent(`${payload}.${sig}`)}`);
  expect(internal.status()).toBe(403);

  const raw = await request.get("/api/image?url=https://127.0.0.1/admin");
  expect(raw.status()).toBe(403);
});

test("search gabungan menemukan Arelyn dari sumber cadangan dan bisa dibaca", async ({ page }) => {
  await page.goto("/komik?q=arelyn");
  await expect(page.getByTestId("comic-card").first()).toContainText("Arelyn Is Sick and Tired");
  await expect(page.getByTestId("comic-card").first()).toContainText("AI");
  await page.getByTestId("comic-card").first().click();
  await expect(page).not.toHaveURL(/source=/);
  await expect(page.getByRole("heading", { name: /Arelyn/ })).toBeVisible();
  await expect(page.getByText(/kiryuu · Chapter 92/)).toBeVisible();
  await page.getByRole("link", { name: "Chapter Terbaru" }).click();
  await expect(page).toHaveURL(/chapter-92.*source=kiryuu/);
  await expect(page.getByAltText("Halaman 1", { exact: true })).toBeVisible();
});

test("sensitive content: satu tombol, mati default, bisa dinyalakan dan bertahan", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("Contoh Yaoi Tersembunyi")).toHaveCount(0);
  await expect(page.getByText("Contoh Ecchi Tersembunyi")).toHaveCount(0);

  await page.goto("/komik");
  await expect(page.getByRole("button", { name: "Yaoi", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Historical", exact: true })).toBeVisible();

  await page.getByRole("link", { name: /Akun/ }).click();
  await expect(page.getByRole("heading", { name: "Pengaturan" })).toBeVisible();
  await expect(page.getByRole("switch")).toHaveCount(1);
  const sensitive = page.getByRole("switch", { name: "Sensitive Content" });
  await expect(sensitive).toHaveAttribute("aria-checked", "false");
  await sensitive.click();
  await expect(sensitive).toHaveAttribute("aria-checked", "true");

  await page.reload();
  await expect(page.getByRole("switch", { name: "Sensitive Content" })).toHaveAttribute("aria-checked", "true");

  await page.goto("/");
  await expect(page.getByText("Contoh Yaoi Tersembunyi").first()).toBeVisible();
  await expect(page.getByText("Contoh Ecchi Tersembunyi").first()).toBeVisible();

  await page.goto("/akun");
  await page.getByRole("switch", { name: "Sensitive Content" }).click();
  await expect(page.getByRole("switch", { name: "Sensitive Content" })).toHaveAttribute("aria-checked", "false");
  await page.goto("/");
  await expect(page.getByText("Contoh Yaoi Tersembunyi")).toHaveCount(0);
});

test("rentang chapter dan cari chapter awal serta desimal", async ({ page }) => {
  await page.goto("/komik/883432-eleceed");
  await expect(page.getByRole("heading", { name: /Eleceed/ })).toBeVisible();
  await expect(page.getByText("Daftar Chapter (426)")).toBeVisible();
  // Rentang terbaru terbuka default, chapter awal belum dirender.
  await expect(page.getByRole("link", { name: /^Chapter 426( |$)/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /^Chapter 1( |$)/ })).toHaveCount(0);

  await page.getByRole("button", { name: "Chapter Awal", exact: true }).click();
  await expect(page.getByRole("link", { name: /^Chapter 1( |$)/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /^Chapter 50( |$)/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /^Chapter 426( |$)/ })).toHaveCount(0);

  await page.getByRole("button", { name: "101-150", exact: true }).click();
  await expect(page.getByRole("link", { name: /^Chapter 150( |$)/ })).toBeVisible();

  await page.getByLabel("Cari chapter").fill("3");
  await expect(page.getByRole("link", { name: /^Chapter 3( |$)/ })).toBeVisible();
  await page.getByRole("link", { name: /^Chapter 3( |$)/ }).click();
  await expect(page).toHaveURL(/eleceed-chapter-3/);
  await expect(page.getByAltText("Halaman 1", { exact: true })).toBeVisible();

  await page.goto(`/komik/${EVIL}`);
  await page.getByLabel("Cari chapter").fill("124.5");
  await expect(page.getByRole("link", { name: /^Chapter 124.5( |$)/ })).toBeVisible();
  await page.getByRole("link", { name: /^Chapter 124.5( |$)/ }).click();
  await expect(page).toHaveURL(/chapter-124-5/);
  await expect(page.getByAltText("Halaman 1", { exact: true })).toBeVisible();

  await page.goto(`/komik/${EVIL}`);
  await page.getByLabel("Cari chapter").fill("122.5");
  await expect(page.getByText(/Chapter persis tidak ada/)).toBeVisible();
  await expect(page.getByRole("link", { name: /^Chapter 124( |$)/ })).toBeVisible();
});
