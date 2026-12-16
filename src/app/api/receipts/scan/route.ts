import { NextResponse } from "next/server";
import { requireApiAccess } from "@/lib/api-auth";
import { scanReceiptImage } from "@/lib/receipt-scanner";

export const dynamic = "force-dynamic";

const MAX_BYTES = 6 * 1024 * 1024;
const ALLOWED_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
]);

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
        { error: "Receipt photo must be under 6 MB" },
        { status: 400 },
      );
    }

    const mimeType = file.type.toLowerCase();
    if (!ALLOWED_TYPES.has(mimeType)) {
      return NextResponse.json(
        { error: "Use a JPG, PNG, or WebP receipt image" },
        { status: 400 },
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const result = await scanReceiptImage({
      imageBase64: buffer.toString("base64"),
      mimeType: mimeType === "image/jpg" ? "image/jpeg" : mimeType,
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
