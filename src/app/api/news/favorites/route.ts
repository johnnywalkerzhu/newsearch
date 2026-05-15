import { NextResponse } from "next/server";
import { addFavorite, clearFavorites, deleteFavorite, listFavorites } from "@/lib/news/favorites";

export const runtime = "nodejs";

export async function GET() {
  return NextResponse.json({ favorites: listFavorites() });
}

export async function POST(request: Request) {
  const body = await request.json();

  if (!body?.item?.id) {
    return NextResponse.json({ error: "Missing favorite item" }, { status: 400 });
  }

  return NextResponse.json({ favorites: addFavorite(body.item) });
}

export async function DELETE(request: Request) {
  const body = await request.json().catch(() => ({}));

  if (body?.id) {
    return NextResponse.json({ favorites: deleteFavorite(body.id) });
  }

  return NextResponse.json({ favorites: clearFavorites() });
}

