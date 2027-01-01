import { NextRequest, NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";

export const dynamic = "force-dynamic";

const SAFE_VIDEO_NAME = /^[a-z0-9._-]+\.mp4$/i;

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ filename: string }> }
) {
  const { filename } = await params;
  const safeFilename = path.basename(filename || "");

  if (!SAFE_VIDEO_NAME.test(safeFilename)) {
    return NextResponse.json({ error: "Invalid video filename" }, { status: 400 });
  }

  const filePath = path.join("/data/downloads/videos", safeFilename);
  if (!fs.existsSync(/*turbopackIgnore: true*/ filePath)) {
    return NextResponse.json({ error: "Video not found" }, { status: 404 });
  }

  const stat = fs.statSync(/*turbopackIgnore: true*/ filePath);
  const range = req.headers.get("range");

  if (range) {
    const match = /bytes=(\d+)-(\d*)/.exec(range);
    if (match) {
      const start = parseInt(match[1], 10);
      const end = match[2] ? Math.min(parseInt(match[2], 10), stat.size - 1) : stat.size - 1;
      if (start <= end && start < stat.size) {
        const chunkSize = end - start + 1;
        const stream = fs.createReadStream(/*turbopackIgnore: true*/ filePath, { start, end });
        return new Response(Readable.toWeb(stream) as any, {
          status: 206,
          headers: {
            "Content-Range": `bytes ${start}-${end}/${stat.size}`,
            "Accept-Ranges": "bytes",
            "Content-Length": String(chunkSize),
            "Content-Type": "video/mp4",
            "Cache-Control": "public, max-age=86400",
          },
        });
      }
    }
  }

  const stream = fs.createReadStream(/*turbopackIgnore: true*/ filePath);
  return new Response(Readable.toWeb(stream) as any, {
    status: 200,
    headers: {
      "Accept-Ranges": "bytes",
      "Content-Length": String(stat.size),
      "Content-Type": "video/mp4",
      "Cache-Control": "public, max-age=86400",
    },
  });
}

export async function HEAD(
  _req: NextRequest,
  { params }: { params: Promise<{ filename: string }> }
) {
  const { filename } = await params;
  const safeFilename = path.basename(filename || "");
  if (!SAFE_VIDEO_NAME.test(safeFilename)) {
    return new Response(null, { status: 400 });
  }
  const filePath = path.join("/data/downloads/videos", safeFilename);
  if (!fs.existsSync(/*turbopackIgnore: true*/ filePath)) {
    return new Response(null, { status: 404 });
  }
  const stat = fs.statSync(/*turbopackIgnore: true*/ filePath);
  return new Response(null, {
    status: 200,
    headers: {
      "Accept-Ranges": "bytes",
      "Content-Length": String(stat.size),
      "Content-Type": "video/mp4",
      "Cache-Control": "public, max-age=86400",
    },
  });
}
