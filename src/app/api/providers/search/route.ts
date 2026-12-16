import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSettings } from "@/lib/settings";

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const latitude = parseFloat(searchParams.get("latitude") || "");
    const longitude = parseFloat(searchParams.get("longitude") || "");
    const radiusParam = searchParams.get("radius");
    const radius = radiusParam ? parseFloat(radiusParam) : (await getSettings()).defaultSearchRadiusKm; // km
    const categoryId = searchParams.get("categoryId");
    const query = searchParams.get("query");

    if (Number.isNaN(latitude) || Number.isNaN(longitude)) {
      return NextResponse.json(
        { error: "Latitude e longitude são obrigatórias" },
        { status: 400 }
      );
    }
    if (!(radius > 0) || radius > 100) {
      return NextResponse.json(
        { error: "Raio deve estar entre 0 e 100 km" },
        { status: 400 }
      );
    }

    // Pré-filtro por caixa geográfica (usa o índice lat/long); distância exata depois
    const dLat = radius / 111;
    const dLon = radius / (111 * Math.max(Math.cos((latitude * Math.PI) / 180), 0.01));

    const providers = await prisma.provider.findMany({
      where: {
        user: { isActive: true },
        latitude: { gte: latitude - dLat, lte: latitude + dLat },
        longitude: { gte: longitude - dLon, lte: longitude + dLon },
        ...(categoryId ? { categories: { some: { categoryId } } } : {}),
        ...(query
          ? {
              OR: [
                { tradeName: { contains: query, mode: "insensitive" } },
                { legalName: { contains: query, mode: "insensitive" } },
                { description: { contains: query, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      include: {
        categories: { include: { category: true } },
        reviews: { where: { isApproved: true }, select: { rating: true } },
      },
    });

    const result = providers
      .map(({ reviews, document: _document, userId: _userId, ...provider }) => {
        const avgRating = reviews.length
          ? reviews.reduce((sum: number, r: { rating: number }) => sum + r.rating, 0) /
            reviews.length
          : 0;
        return {
          ...provider,
          distance: haversineKm(latitude, longitude, provider.latitude, provider.longitude),
          avgRating,
          _count: { reviews: reviews.length },
        };
      })
      .filter((p) => p.distance <= radius)
      .sort((a, b) => a.distance - b.distance);

    return NextResponse.json({ providers: result, total: result.length, radius });
  } catch (error) {
    console.error("Search error:", error);
    return NextResponse.json(
      { error: "Erro ao buscar fornecedores" },
      { status: 500 }
    );
  }
}
