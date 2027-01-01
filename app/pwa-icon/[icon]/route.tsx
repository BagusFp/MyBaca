import { ImageResponse } from "next/og";

const ICONS = {
  "icon-180.png": { size: 180, maskable: false },
  "icon-192.png": { size: 192, maskable: false },
  "icon-512.png": { size: 512, maskable: false },
  "maskable-192.png": { size: 192, maskable: true },
  "maskable-512.png": { size: 512, maskable: true },
} as const;

export function generateStaticParams() {
  return Object.keys(ICONS).map((icon) => ({ icon }));
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ icon: string }> },
) {
  const { icon } = await params;
  const config = ICONS[icon as keyof typeof ICONS];
  if (!config) return new Response("Ikon tidak dikenal.", { status: 404 });

  const { size, maskable } = config;
  const fontSize = Math.round(size * (maskable ? 0.19 : 0.24));

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#101010",
          fontFamily: "sans-serif",
          fontSize,
          fontWeight: 800,
          letterSpacing: -Math.max(1, Math.round(size * 0.008)),
        }}
      >
        <span style={{ color: "#ffffff" }}>My</span>
        <span style={{ color: "#9b7ede" }}>Baca</span>
      </div>
    ),
    {
      width: size,
      height: size,
      headers: {
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    },
  );
}
