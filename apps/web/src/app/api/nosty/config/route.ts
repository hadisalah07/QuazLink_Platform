import { NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";

export const dynamic = "force-dynamic";

const CONFIG_DIR = fs.existsSync("/data/downloads")
  ? "/data/downloads"
  : path.join(process.cwd(), ".nosty-data");
const CONFIG_PATH = path.join(CONFIG_DIR, ".nosty-config.json");

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
};

export async function GET() {
  try {
    if (!fs.existsSync(CONFIG_PATH)) {
      return NextResponse.json(
        { success: true, config: null },
        { headers: NO_STORE_HEADERS }
      );
    }
    const raw = fs.readFileSync(CONFIG_PATH, "utf-8");
    const parsed = JSON.parse(raw);
    return NextResponse.json(
      { success: true, config: parsed },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to read config" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function POST(request: Request) {
  try {
    const rawBody = await request.text();
    if (!rawBody || rawBody.length > 20 * 1024 * 1024) {
      return NextResponse.json(
        { success: false, error: "Invalid or oversized config payload" },
        { status: 400 }
      );
    }
    const parsed = JSON.parse(rawBody);
    const nextConfig =
      parsed && typeof parsed === "object" && "config" in parsed
        ? parsed.config
        : parsed;

    if (!nextConfig || typeof nextConfig !== "object" || Array.isArray(nextConfig)) {
      return NextResponse.json(
        { success: false, error: "Config must be a JSON object" },
        { status: 400 }
      );
    }

    fs.mkdirSync(CONFIG_DIR, { recursive: true });
    const tmpPath = `${CONFIG_PATH}.tmp_${Date.now()}`;
    fs.writeFileSync(tmpPath, JSON.stringify(nextConfig), "utf-8");
    fs.renameSync(tmpPath, CONFIG_PATH);

    return NextResponse.json(
      { success: true, savedAt: new Date().toISOString() },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to save config" },
      { status: 500 }
    );
  }
}

export async function DELETE() {
  try {
    if (fs.existsSync(CONFIG_PATH)) {
      fs.unlinkSync(CONFIG_PATH);
    }
    return NextResponse.json(
      { success: true, reset: true },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to reset config" },
      { status: 500 }
    );
  }
}
