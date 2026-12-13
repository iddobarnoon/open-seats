import { promises as fs } from "fs";
import path from "path";
import { NextResponse, type NextRequest } from "next/server";

/* Serves review files (images, video) from inside the project folder only. Local only. */
const TYPES: Record<string, string> = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif", ".mp4": "video/mp4", ".mov": "video/quicktime", ".svg": "image/svg+xml" };

export async function GET(req: NextRequest) {
  if (process.env.NODE_ENV === "production") return new NextResponse(null, { status: 404 });
  const root = process.cwd();
  const p = path.resolve(root, req.nextUrl.searchParams.get("p") ?? "");
  if (!p.startsWith(root + path.sep) || p.includes(`${path.sep}.data${path.sep}`)) return new NextResponse(null, { status: 403 });
  try {
    const buf = await fs.readFile(p);
    return new NextResponse(buf, { headers: { "content-type": TYPES[path.extname(p).toLowerCase()] ?? "application/octet-stream" } });
  } catch {
    return new NextResponse(null, { status: 404 });
  }
}
