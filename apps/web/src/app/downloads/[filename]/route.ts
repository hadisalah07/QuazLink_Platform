import { NextRequest, NextResponse } from "next/server";
import fs from "node:fs";
import { Readable } from "node:stream";
import path from "node:path";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ filename: string }> }
) {
  const { filename } = await params;
  const safeFilename = path.basename(filename);

  // Candidate paths on host / container
  const candidates = [
    path.join("/data/downloads", safeFilename),
    path.join(process.cwd(), "public", "downloads", safeFilename),
    path.join(process.cwd(), "apps", "web", "public", "downloads", safeFilename),
  ];

  let foundPath: string | null = null;
  for (const c of candidates) {
    if (fs.existsSync(/*turbopackIgnore: true*/ c)) {
      foundPath = c;
      break;
    }
  }

  if (foundPath) {
    const stat = fs.statSync(/*turbopackIgnore: true*/ foundPath);
    const range = req.headers.get("range");

    if (range) {
      const parts = range.replace(/bytes=/, "").split("-");
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? parseInt(parts[1], 10) : stat.size - 1;
      const chunkSize = end - start + 1;
      const stream = fs.createReadStream(/*turbopackIgnore: true*/ foundPath, { start, end });
      const webStream = Readable.toWeb(stream);

      return new Response(webStream as any, {
        status: 206,
        headers: {
          "Content-Range": `bytes ${start}-${end}/${stat.size}`,
          "Accept-Ranges": "bytes",
          "Content-Length": chunkSize.toString(),
          "Content-Type": "application/octet-stream",
          "Content-Disposition": `attachment; filename="${safeFilename}"`,
          "Cache-Control": "no-cache, no-store, must-revalidate, max-age=0, s-maxage=0",
          "Pragma": "no-cache",
          "Expires": "0",
          "X-Content-Type-Options": "nosniff",
        },
      });
    }

    const stream = fs.createReadStream(/*turbopackIgnore: true*/ foundPath);
    const webStream = Readable.toWeb(stream);

    return new Response(webStream as any, {
      status: 200,
      headers: {
        "Content-Length": stat.size.toString(),
        "Content-Type": "application/octet-stream",
        "Content-Disposition": `attachment; filename="${safeFilename}"`,
        "Accept-Ranges": "bytes",
        "Cache-Control": "no-cache, no-store, must-revalidate, max-age=0, s-maxage=0",
        "Pragma": "no-cache",
        "Expires": "0",
      },
    });
  }

  // Fallback to GitHub Release CDN
  const cdnMap: Record<string, string> = {
    "QuazHomeTV.apk": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/tv-v1.1.1/QuazHomeTV.apk",
    "QuazHomeTV-v1.1.1.apk": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/tv-v1.1.1/QuazHomeTV.apk",
    "QuazHomeTV-v1.1.0.apk": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/tv-v1.1.0/QuazHomeTV.apk",
    "QuazHomeTV-v1.0.9.apk": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/tv-v1.0.9/QuazHomeTV.apk",
    "QuazHomeTV-v1.0.8.apk": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/tv-v1.0.8/QuazHomeTV.apk",
    "QuazHomeTV-v1.0.7.apk": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/tv-v1.0.7/QuazHomeTV.apk",
    "QuazHomeTV-v1.0.6.apk": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/tv-v1.0.6/QuazHomeTV.apk",
    "QuazHomeTV-v1.0.5.apk": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/tv-v1.0.5/QuazHomeTV.apk",
    "QuazHomeTV-v1.0.4.apk": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/tv-v1.0.4/QuazHomeTV.apk",
    "QuazHomeTV-v1.0.3.apk": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/tv-v1.0.4/QuazHomeTV.apk",
    "QuazHomeTV-v1.0.2.apk": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/tv-v1.0.2/QuazHomeTV.apk",
    "QuazHomeTV-v1.0.1.apk": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/tv-v1.0.1/QuazHomeTV.apk",
    "QuazLink-POS-Setup-v1.4.14.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.4.14/QuazLink-POS-Setup-v1.4.14.exe",
    "QuazLink-POS-Portable-v1.4.14.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.4.14/QuazLink-POS-Portable-v1.4.14.zip",
    "QuazLink-POS-Legacy-Win7-Setup-v1.4.14.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.4.0/QuazLink-POS-Legacy-Win7-Setup-v1.4.0.exe",
    "QuazLink-POS-Legacy-Win7-Portable-v1.4.14.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.4.0/QuazLink-POS-Legacy-Win7-Portable-v1.4.0.zip",
    "QuazLink-POS-Patch-v1.4.14.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.4.14/QuazLink-POS-Patch-v1.4.14.zip",
    "QuazLink-POS-Setup-v1.4.13.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.4.13/QuazLink-POS-Setup-v1.4.13.exe",
    "QuazLink-POS-Portable-v1.4.13.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.4.13/QuazLink-POS-Portable-v1.4.13.zip",
    "QuazLink-POS-Legacy-Win7-Setup-v1.4.13.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.4.0/QuazLink-POS-Legacy-Win7-Setup-v1.4.0.exe",
    "QuazLink-POS-Legacy-Win7-Portable-v1.4.13.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.4.0/QuazLink-POS-Legacy-Win7-Portable-v1.4.0.zip",
    "QuazLink-POS-Patch-v1.4.13.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.4.13/QuazLink-POS-Patch-v1.4.13.zip",
    "QuazLink-POS-Setup-v1.4.12.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.4.12/QuazLink-POS-Setup-v1.4.12.exe",
    "QuazLink-POS-Portable-v1.4.12.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.4.12/QuazLink-POS-Portable-v1.4.12.zip",
    "QuazLink-POS-Legacy-Win7-Setup-v1.4.12.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.4.0/QuazLink-POS-Legacy-Win7-Setup-v1.4.0.exe",
    "QuazLink-POS-Legacy-Win7-Portable-v1.4.12.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.4.0/QuazLink-POS-Legacy-Win7-Portable-v1.4.0.zip",
    "QuazLink-POS-Patch-v1.4.12.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.4.12/QuazLink-POS-Patch-v1.4.12.zip",
    "QuazLink-POS-Setup-v1.4.11.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.4.11/QuazLink-POS-Setup-v1.4.11.exe",
    "QuazLink-POS-Portable-v1.4.11.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.4.11/QuazLink-POS-Portable-v1.4.11.zip",
    "QuazLink-POS-Legacy-Win7-Setup-v1.4.11.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.4.0/QuazLink-POS-Legacy-Win7-Setup-v1.4.0.exe",
    "QuazLink-POS-Legacy-Win7-Portable-v1.4.11.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.4.0/QuazLink-POS-Legacy-Win7-Portable-v1.4.0.zip",
    "QuazLink-POS-Patch-v1.4.11.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.4.11/QuazLink-POS-Patch-v1.4.11.zip",
    "QuazLink-POS-Setup-v1.4.10.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.4.10/QuazLink-POS-Setup-v1.4.10.exe",
    "QuazLink-POS-Portable-v1.4.10.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.4.10/QuazLink-POS-Portable-v1.4.10.zip",
    "QuazLink-POS-Legacy-Win7-Setup-v1.4.10.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.4.0/QuazLink-POS-Legacy-Win7-Setup-v1.4.0.exe",
    "QuazLink-POS-Legacy-Win7-Portable-v1.4.10.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.4.0/QuazLink-POS-Legacy-Win7-Portable-v1.4.0.zip",
    "QuazLink-POS-Patch-v1.4.10.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.4.10/QuazLink-POS-Patch-v1.4.10.zip",
    "QuazLink-POS-Setup-v1.4.9.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.4.9/QuazLink-POS-Setup-v1.4.9.exe",
    "QuazLink-POS-Portable-v1.4.9.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.4.9/QuazLink-POS-Portable-v1.4.9.zip",
    "QuazLink-POS-Legacy-Win7-Setup-v1.4.9.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.4.0/QuazLink-POS-Legacy-Win7-Setup-v1.4.0.exe",
    "QuazLink-POS-Legacy-Win7-Portable-v1.4.9.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.4.0/QuazLink-POS-Legacy-Win7-Portable-v1.4.0.zip",
    "QuazLink-POS-Patch-v1.4.9.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.4.9/QuazLink-POS-Patch-v1.4.9.zip",
    "QuazLink-POS-Setup-v1.4.8.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.4.8/QuazLink-POS-Setup-v1.4.8.exe",
    "QuazLink-POS-Portable-v1.4.8.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.4.8/QuazLink-POS-Portable-v1.4.8.zip",
    "QuazLink-POS-Legacy-Win7-Setup-v1.4.8.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.4.0/QuazLink-POS-Legacy-Win7-Setup-v1.4.0.exe",
    "QuazLink-POS-Legacy-Win7-Portable-v1.4.8.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.4.0/QuazLink-POS-Legacy-Win7-Portable-v1.4.0.zip",
    "QuazLink-POS-Patch-v1.4.8.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.4.8/QuazLink-POS-Patch-v1.4.8.zip",
    "QuazLink-POS-Setup-v1.4.7.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.4.7/QuazLink-POS-Setup-v1.4.7.exe",
    "QuazLink-POS-Portable-v1.4.7.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.4.7/QuazLink-POS-Portable-v1.4.7.zip",
    "QuazLink-POS-Legacy-Win7-Setup-v1.4.7.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.4.0/QuazLink-POS-Legacy-Win7-Setup-v1.4.0.exe",
    "QuazLink-POS-Legacy-Win7-Portable-v1.4.7.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.4.0/QuazLink-POS-Legacy-Win7-Portable-v1.4.0.zip",
    "QuazLink-POS-Patch-v1.4.7.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.4.7/QuazLink-POS-Patch-v1.4.7.zip",
    "QuazLink-POS-Setup-v1.4.6.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.4.6/QuazLink-POS-Setup-v1.4.6.exe",
    "QuazLink-POS-Portable-v1.4.6.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.4.6/QuazLink-POS-Portable-v1.4.6.zip",
    "QuazLink-POS-Legacy-Win7-Setup-v1.4.6.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.4.0/QuazLink-POS-Legacy-Win7-Setup-v1.4.0.exe",
    "QuazLink-POS-Legacy-Win7-Portable-v1.4.6.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.4.0/QuazLink-POS-Legacy-Win7-Portable-v1.4.0.zip",
    "QuazLink-POS-Patch-v1.4.6.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.4.6/QuazLink-POS-Patch-v1.4.6.zip",
    "QuazLink-POS-Setup-v1.4.5.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.4.5/QuazLink-POS-Setup-v1.4.5.exe",
    "QuazLink-POS-Portable-v1.4.5.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.4.5/QuazLink-POS-Portable-v1.4.5.zip",
    "QuazLink-POS-Legacy-Win7-Setup-v1.4.5.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.4.0/QuazLink-POS-Legacy-Win7-Setup-v1.4.0.exe",
    "QuazLink-POS-Legacy-Win7-Portable-v1.4.5.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.4.0/QuazLink-POS-Legacy-Win7-Portable-v1.4.0.zip",
    "QuazLink-POS-Patch-v1.4.5.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.4.5/QuazLink-POS-Patch-v1.4.5.zip",
    "QuazLink-POS-Setup-v1.4.4.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.4.4/QuazLink-POS-Setup-v1.4.4.exe",
    "QuazLink-POS-Portable-v1.4.4.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.4.4/QuazLink-POS-Portable-v1.4.4.zip",
    "QuazLink-POS-Legacy-Win7-Setup-v1.4.4.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.4.0/QuazLink-POS-Legacy-Win7-Setup-v1.4.0.exe",
    "QuazLink-POS-Legacy-Win7-Portable-v1.4.4.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.4.0/QuazLink-POS-Legacy-Win7-Portable-v1.4.0.zip",
    "QuazLink-POS-Patch-v1.4.4.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.4.4/QuazLink-POS-Patch-v1.4.4.zip",
    "QuazLink-POS-Setup-v1.4.3.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.4.3/QuazLink-POS-Setup-v1.4.3.exe",
    "QuazLink-POS-Portable-v1.4.3.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.4.3/QuazLink-POS-Portable-v1.4.3.zip",
    "QuazLink-POS-Legacy-Win7-Setup-v1.4.3.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.4.0/QuazLink-POS-Legacy-Win7-Setup-v1.4.0.exe",
    "QuazLink-POS-Legacy-Win7-Portable-v1.4.3.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.4.0/QuazLink-POS-Legacy-Win7-Portable-v1.4.0.zip",
    "QuazLink-POS-Patch-v1.4.3.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.4.3/QuazLink-POS-Patch-v1.4.3.zip",
    "QuazLink-POS-Setup-v1.4.2.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.4.2/QuazLink-POS-Setup-v1.4.2.exe",
    "QuazLink-POS-Portable-v1.4.2.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.4.2/QuazLink-POS-Portable-v1.4.2.zip",
    "QuazLink-POS-Legacy-Win7-Setup-v1.4.2.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.4.0/QuazLink-POS-Legacy-Win7-Setup-v1.4.0.exe",
    "QuazLink-POS-Legacy-Win7-Portable-v1.4.2.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.4.0/QuazLink-POS-Legacy-Win7-Portable-v1.4.0.zip",
    "QuazLink-POS-Patch-v1.4.2.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.4.2/QuazLink-POS-Patch-v1.4.2.zip",
    "QuazLink-POS-Setup-v1.4.1.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.4.1/QuazLink-POS-Setup-v1.4.1.exe",
    "QuazLink-POS-Portable-v1.4.1.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.4.1/QuazLink-POS-Portable-v1.4.1.zip",
    "QuazLink-POS-Legacy-Win7-Setup-v1.4.1.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.4.1/QuazLink-POS-Legacy-Win7-Setup-v1.4.1.exe",
    "QuazLink-POS-Legacy-Win7-Portable-v1.4.1.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.4.1/QuazLink-POS-Legacy-Win7-Portable-v1.4.1.zip",
    "QuazLink-POS-Patch-v1.4.1.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.4.1/QuazLink-POS-Patch-v1.4.1.zip",
    "QuazLink-POS-Setup-v1.4.0.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.4.0/QuazLink-POS-Setup-v1.4.0.exe",
    "QuazLink-POS-Portable-v1.4.0.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.4.0/QuazLink-POS-Portable-v1.4.0.zip",
    "QuazLink-POS-Legacy-Win7-Setup-v1.4.0.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.4.0/QuazLink-POS-Legacy-Win7-Setup-v1.4.0.exe",
    "QuazLink-POS-Legacy-Win7-Portable-v1.4.0.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.4.0/QuazLink-POS-Legacy-Win7-Portable-v1.4.0.zip",
    "QuazLink-POS-Patch-v1.4.0.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.4.0/QuazLink-POS-Patch-v1.4.0.zip",
    "QuazLink-POS-Patch.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.4.14/QuazLink-POS-Patch-v1.4.14.zip",
    "QuazLink-Runner-Setup-v26.10.27.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/v26.10.27/QuazLink-Runner-Setup-v26.10.27.exe",
    "QuazLink-Runner-Setup-v26.10.26.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/v26.10.26/QuazLink-Runner-Setup-v26.10.26.exe",
    "QuazLink-Runner-Setup-v26.10.25.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/v26.10.25/QuazLink-Runner-Setup-v26.10.25.exe",
    "QuazLink-Runner-Setup-v26.10.24.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/v26.10.24/QuazLink-Runner-Setup-v26.10.24.exe",
    "QuazLink-Runner-Setup-v26.10.23.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/v26.10.23/QuazLink-Runner-Setup-v26.10.23.exe",
    "QuazLink-Runner-Setup-v26.10.22.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/v26.10.22/QuazLink-Runner-Setup-v26.10.22.exe",
    "QuazLink-Runner-Setup-v26.10.21.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/v26.10.21/QuazLink-Runner-Setup-v26.10.21.exe",
    "QuazLink-Runner-Setup-v26.10.20.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/v26.10.20/QuazLink-Runner-Setup-v26.10.20.exe",
    "QuazLink-Runner-Setup-v26.10.19.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/v26.10.19/QuazLink-Runner-Setup-v26.10.19.exe",
    "QuazLink-Runner-Setup-v26.10.18.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/v26.10.18/QuazLink-Runner-Setup-v26.10.18.exe",
    "QuazLink-Runner-Setup-v26.10.17.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/v26.10.17/QuazLink-Runner-Setup-v26.10.17.exe",
    "QuazLink-Runner-Setup-v26.10.16.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/v26.10.16/QuazLink-Runner-Setup-v26.10.16.exe",
    "QuazLink-Runner-Setup-v26.10.14.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/v26.10.17/QuazLink-Runner-Setup.exe",
    "QuazLink-Runner-Setup-v26.10.13.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/v26.10.13/QuazLink-Runner-Setup-v26.10.13.exe",
    "QuazLink-Runner-Setup.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/v26.10.27/QuazLink-Runner-Setup.exe",
    "QuazLink-POS-Setup-v1.3.7.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.3.7/QuazLink-POS-Setup-v1.3.7.exe",
    "QuazLink-POS-Setup-v1.3.6.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.3.6/QuazLink-POS-Setup-v1.3.6.exe",
    "QuazLink-POS-Setup-v1.3.5.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.3.5/QuazLink-POS-Setup-v1.3.5.exe",
    "QuazLink-POS-Setup-v1.3.4.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.3.4/QuazLink-POS-Setup-v1.3.4.exe",
    "QuazLink-POS-Setup-v1.3.3.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.3.3/QuazLink-POS-Setup-v1.3.3.exe",
    "QuazLink-POS-Setup-v1.3.2.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.3.2/QuazLink-POS-Setup-v1.3.2.exe",
    "QuazLink-POS-Setup-v1.3.1.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.3.1/QuazLink-POS-Setup-v1.3.1.exe",
    "QuazLink-POS-Setup-v1.3.0.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.3.0/QuazLink-POS-Setup-v1.3.0.exe",
    "QuazLink-POS-Setup-v1.2.9.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.2.9/QuazLink-POS-Setup-v1.2.9.exe",
    "QuazLink-POS-Setup-v1.2.8.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.2.8/QuazLink-POS-Setup-v1.2.8.exe",
    "QuazLink-POS-Setup-v1.2.7.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.2.7/QuazLink-POS-Setup-v1.2.7.exe",
    "QuazLink-POS-Setup-v1.2.6.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.2.6/QuazLink-POS-Setup-v1.2.6.exe",
    "QuazLink-POS-Setup-v1.2.5.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.2.5/QuazLink-POS-Setup-v1.2.5.exe",
    "QuazLink-POS-Setup-v1.2.4.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.2.4/QuazLink-POS-Setup-v1.2.4.exe",
    "QuazLink-POS-Setup-v1.2.1.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.2.1/QuazLink-POS-Setup-v1.2.1.exe",
    "QuazLink-POS-Setup-v1.2.0.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.2.0/QuazLink-POS-Setup-v1.2.0.exe",
    "QuazLink-POS-Setup-v1.1.0.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.1.0/QuazLink-POS-Setup-v1.1.0.exe",
    "QuazLink-POS-Setup.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.4.14/QuazLink-POS-Setup-v1.4.14.exe",
    "QuazLink-POS-Portable-v1.3.7.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.3.7/QuazLink-POS-Portable-v1.3.7.zip",
    "QuazLink-POS-Portable-v1.3.6.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.3.6/QuazLink-POS-Portable-v1.3.6.zip",
    "QuazLink-POS-Portable-v1.3.5.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.3.5/QuazLink-POS-Portable-v1.3.5.zip",
    "QuazLink-POS-Portable-v1.3.4.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.3.4/QuazLink-POS-Portable-v1.3.4.zip",
    "QuazLink-POS-Portable-v1.3.3.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.3.3/QuazLink-POS-Portable-v1.3.3.zip",
    "QuazLink-POS-Portable-v1.3.2.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.3.2/QuazLink-POS-Portable-v1.3.2.zip",
    "QuazLink-POS-Portable-v1.3.1.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.3.1/QuazLink-POS-Portable-v1.3.1.zip",
    "QuazLink-POS-Portable-v1.3.0.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.3.0/QuazLink-POS-Portable-v1.3.0.zip",
    "QuazLink-POS-Portable-v1.2.9.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.2.9/QuazLink-POS-Portable-v1.2.9.zip",
    "QuazLink-POS-Portable-v1.2.8.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.2.8/QuazLink-POS-Portable-v1.2.8.zip",
    "QuazLink-POS-Portable-v1.2.7.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.2.7/QuazLink-POS-Portable-v1.2.7.zip",
    "QuazLink-POS-Portable-v1.2.6.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.2.6/QuazLink-POS-Portable-v1.2.6.zip",
    "QuazLink-POS-Portable-v1.2.5.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.2.5/QuazLink-POS-Portable-v1.2.5.zip",
    "QuazLink-POS-Portable-v1.2.4.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.2.4/QuazLink-POS-Portable-v1.2.4.zip",
    "QuazLink-POS-Portable-v1.2.1.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.2.1/QuazLink-POS-Portable-v1.2.1.zip",
    "QuazLink-POS-Portable-v1.2.0.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.2.0/QuazLink-POS-Portable-v1.2.0.zip",
    "QuazLink-POS-Portable-v1.1.0.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.1.0/QuazLink-POS-Portable-v1.1.0.zip",
    "QuazLink-POS-Portable.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.4.14/QuazLink-POS-Portable-v1.4.14.zip",
    "QuazLink-POS-Legacy-Win7-Setup-v1.3.7.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.3.7/QuazLink-POS-Legacy-Win7-Setup-v1.3.7.exe",
    "QuazLink-POS-Legacy-Win7-Setup-v1.3.6.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.3.6/QuazLink-POS-Legacy-Win7-Setup-v1.3.6.exe",
    "QuazLink-POS-Legacy-Win7-Setup-v1.3.5.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.3.5/QuazLink-POS-Legacy-Win7-Setup-v1.3.5.exe",
    "QuazLink-POS-Legacy-Win7-Setup-v1.3.4.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.3.4/QuazLink-POS-Legacy-Win7-Setup-v1.3.4.exe",
    "QuazLink-POS-Legacy-Win7-Setup-v1.3.3.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.3.3/QuazLink-POS-Legacy-Win7-Setup-v1.3.3.exe",
    "QuazLink-POS-Legacy-Win7-Setup-v1.3.2.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.3.2/QuazLink-POS-Legacy-Win7-Setup-v1.3.2.exe",
    "QuazLink-POS-Legacy-Win7-Setup-v1.3.1.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.3.1/QuazLink-POS-Legacy-Win7-Setup-v1.3.1.exe",
    "QuazLink-POS-Legacy-Win7-Setup-v1.3.0.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.3.0/QuazLink-POS-Legacy-Win7-Setup-v1.3.0.exe",
    "QuazLink-POS-Legacy-Win7-Setup-v1.2.9.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.2.9/QuazLink-POS-Legacy-Win7-Setup-v1.2.9.exe",
    "QuazLink-POS-Legacy-Win7-Setup-v1.2.8.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.2.8/QuazLink-POS-Legacy-Win7-Setup-v1.2.8.exe",
    "QuazLink-POS-Legacy-Win7-Setup-v1.2.7.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.2.7/QuazLink-POS-Legacy-Win7-Setup-v1.2.7.exe",
    "QuazLink-POS-Legacy-Win7-Setup-v1.2.6.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.2.6/QuazLink-POS-Legacy-Win7-Setup-v1.2.6.exe",
    "QuazLink-POS-Legacy-Win7-Setup-v1.2.5.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.2.5/QuazLink-POS-Legacy-Win7-Setup-v1.2.5.exe",
    "QuazLink-POS-Legacy-Win7-Setup-v1.2.4.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.2.4/QuazLink-POS-Legacy-Win7-Setup-v1.2.4.exe",
    "QuazLink-POS-Legacy-Win7-Setup-v1.2.1.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.2.1/QuazLink-POS-Legacy-Win7-Setup-v1.2.1.exe",
    "QuazLink-POS-Legacy-Win7-Setup-v1.2.0.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.2.0/QuazLink-POS-Legacy-Win7-Setup-v1.2.0.exe",
    "QuazLink-POS-Legacy-Win7-Setup-v1.1.0.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.1.0/QuazLink-POS-Legacy-Win7-Setup-v1.1.0.exe",
    "QuazLink-POS-Legacy-Win7-Setup.exe": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.3.7/QuazLink-POS-Legacy-Win7-Setup-v1.3.7.exe",
    "QuazLink-POS-Legacy-Win7-Portable-v1.3.7.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.3.7/QuazLink-POS-Legacy-Win7-Portable-v1.3.7.zip",
    "QuazLink-POS-Legacy-Win7-Portable-v1.3.6.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.3.6/QuazLink-POS-Legacy-Win7-Portable-v1.3.6.zip",
    "QuazLink-POS-Legacy-Win7-Portable-v1.3.5.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.3.5/QuazLink-POS-Legacy-Win7-Portable-v1.3.5.zip",

    "QuazLink-POS-Legacy-Win7-Portable-v1.3.4.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.3.4/QuazLink-POS-Legacy-Win7-Portable-v1.3.4.zip",
    "QuazLink-POS-Legacy-Win7-Portable-v1.3.3.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.3.3/QuazLink-POS-Legacy-Win7-Portable-v1.3.3.zip",
    "QuazLink-POS-Legacy-Win7-Portable-v1.3.2.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.3.2/QuazLink-POS-Legacy-Win7-Portable-v1.3.2.zip",
    "QuazLink-POS-Legacy-Win7-Portable-v1.3.1.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.3.1/QuazLink-POS-Legacy-Win7-Portable-v1.3.1.zip",
    "QuazLink-POS-Legacy-Win7-Portable-v1.3.0.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.3.0/QuazLink-POS-Legacy-Win7-Portable-v1.3.0.zip",
    "QuazLink-POS-Legacy-Win7-Portable-v1.2.9.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.2.9/QuazLink-POS-Legacy-Win7-Portable-v1.2.9.zip",
    "QuazLink-POS-Legacy-Win7-Portable-v1.2.8.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.2.8/QuazLink-POS-Legacy-Win7-Portable-v1.2.8.zip",
    "QuazLink-POS-Legacy-Win7-Portable-v1.2.7.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.2.7/QuazLink-POS-Legacy-Win7-Portable-v1.2.7.zip",
    "QuazLink-POS-Legacy-Win7-Portable-v1.2.6.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.2.6/QuazLink-POS-Legacy-Win7-Portable-v1.2.6.zip",
    "QuazLink-POS-Legacy-Win7-Portable-v1.2.5.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.2.5/QuazLink-POS-Legacy-Win7-Portable-v1.2.5.zip",
    "QuazLink-POS-Legacy-Win7-Portable-v1.2.4.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.2.4/QuazLink-POS-Legacy-Win7-Portable-v1.2.4.zip",
    "QuazLink-POS-Legacy-Win7-Portable-v1.2.1.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.2.1/QuazLink-POS-Legacy-Win7-Portable-v1.2.1.zip",
    "QuazLink-POS-Legacy-Win7-Portable-v1.2.0.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.2.0/QuazLink-POS-Legacy-Win7-Portable-v1.2.0.zip",
    "QuazLink-POS-Legacy-Win7-Portable-v1.1.0.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.1.0/QuazLink-POS-Legacy-Win7-Portable.zip",
    "QuazLink-POS-Legacy-Win7-Portable.zip": "https://github.com/hadisalah07/QuazLink_Platform/releases/download/pos-v1.3.4/QuazLink-POS-Legacy-Win7-Portable-v1.3.4.zip",
  };

  const target = cdnMap[safeFilename];
  if (target) {
    return NextResponse.redirect(target, { status: 307 });
  }

  return NextResponse.json(
    { error: "File not found" },
    {
      status: 404,
      headers: {
        "Cache-Control": "no-cache, no-store, must-revalidate, max-age=0, s-maxage=0",
        "Pragma": "no-cache",
        "Expires": "0",
      },
    }
  );
}
