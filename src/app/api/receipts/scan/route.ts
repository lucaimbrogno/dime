import { NextResponse } from "next/server";
import { requireApiAccess } from "@/lib/api-auth";
import { scanReceiptImage } from "@/lib/receipt-scanner";

export const dynamic = "force-dynamic";

const MAX_BYTES = 12 * 1024 * 1024;
const DIRECT_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
]);
const HEIC_TYPES = new Set([
  "image/heic",
  "image/heif",
  "image/heic-sequence",
  "image/heif-sequence",
]);

function isHeicFile(file: File, mimeType: string): boolean {
  if (HEIC_TYPES.has(mimeType)) return true;
  const lowerName = file.name?.toLowerCase() ?? "";
  return lowerName.endsWith(".heic") || lowerName.endsWith(".heif");
}

async function convertHeicToJpeg(buffer: Buffer): Promise<Buffer> {
  const mod = (await import("heic-convert")) as unknown as {
    default: (opts: {
      buffer: Buffer | Uint8Array;
      format: "JPEG" | "PNG";
      quality?: number;
    }) => Promise<ArrayBuffer | Buffer | Uint8Array>;
  };
  const output = await mod.default({
    buffer,
    format: "JPEG",
    quality: 0.85,
  });
  return Buffer.isBuffer(output)
    ? output
    : Buffer.from(output instanceof Uint8Array ? output : new Uint8Array(output));
}

export async function POST(request: Request) {
  const auth = await requireApiAccess();
  if (!auth.ok) return auth.response;

  try {
    const formData = await request.formData();
    const file = formData.get("image");
    const defaultCurrency = String(formData.get("currency") ?? "CAD");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Please upload or capture a receipt photo" },
        { status: 400 },
      );
    }

    if (file.size === 0 || file.size > MAX_BYTES) {
      return NextResponse.json(
        { error: "Receipt photo must be under 12 MB" },
        { status: 400 },
      );
    }

    const rawMime = file.type.toLowerCase();
    const isHeic = isHeicFile(file, rawMime);

    if (!isHeic && !DIRECT_TYPES.has(rawMime)) {
      return NextResponse.json(
        { error: "Use a JPG, PNG, WebP, or HEIC receipt image" },
        { status: 400 },
      );
    }

    let buffer: Buffer = Buffer.from(await file.arrayBuffer());
    let finalMime = rawMime === "image/jpg" ? "image/jpeg" : rawMime;

    if (isHeic) {
      try {
        buffer = await convertHeicToJpeg(buffer);
        finalMime = "image/jpeg";
      } catch (err) {
        console.error("HEIC conversion failed:", err);
        return NextResponse.json(
          {
            error:
              "Could not convert that HEIC photo. Try taking a screenshot or saving as JPG.",
          },
          { status: 400 },
        );
      }
    }

    const result = await scanReceiptImage({
      imageBase64: buffer.toString("base64"),
      mimeType: finalMime,
      defaultCurrency,
    });

    return NextResponse.json(
      { receipt: result },
      { headers: { "cache-control": "private, no-store" } },
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not scan receipt";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
