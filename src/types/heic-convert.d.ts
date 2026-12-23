declare module "heic-convert" {
  interface HeicConvertOptions {
    buffer: Buffer | Uint8Array;
    format: "JPEG" | "PNG";
    quality?: number;
  }

  export default function heicConvert(
    options: HeicConvertOptions,
  ): Promise<ArrayBuffer | Buffer | Uint8Array>;
}
