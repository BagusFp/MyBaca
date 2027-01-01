const buckets = new Map<string, { count: number; resetAt: number }>();

/** Rate limit sederhana per IP per menit, cukup buat menahan penyalahgunaan bandwidth. */
export function rateLimited(req: Request, bucket: string, limitPerMinute: number): boolean {
  if (process.env.MYBACA_FIXTURE === "1") return false;
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const key = `${bucket}:${ip}`;
  const now = Date.now();
  const entry = buckets.get(key);
  if (!entry || entry.resetAt < now) {
    buckets.set(key, { count: 1, resetAt: now + 60_000 });
    if (buckets.size > 5000) {
      for (const [k, v] of buckets) if (v.resetAt < now) buckets.delete(k);
    }
    return false;
  }
  entry.count += 1;
  return entry.count > limitPerMinute;
}
