import { ImageResponse } from "next/og";

const ALLOWED = new Set([180, 192, 512]);

export async function GET(_req: Request, { params }: { params: Promise<{ size: string }> }) {
  const n = Number((await params).size);
  if (!ALLOWED.has(n)) return new Response("Não encontrado", { status: 404 });
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#7c3aed",
          color: "#ffffff",
          fontSize: n * 0.5,
          fontWeight: 800,
        }}
      >
        M
      </div>
    ),
    { width: n, height: n, headers: { "Cache-Control": "public, max-age=86400" } }
  );
}
