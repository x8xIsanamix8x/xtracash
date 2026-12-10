// 1dfppz4m2jz: el hosting corta con 413 los envíos de más de ~5 MB y una foto de celular pesa 3-8 MB.
// Las fotos de los documentos se reducen en el navegador antes de enviarlas.
export const ACTIVATION_IMAGE_MAX_SIDE = 1600;
const ACTIVATION_IMAGE_QUALITY = 0.8;
// Debajo de esto la foto ya es liviana y no vale la pena recomprimirla.
const ACTIVATION_IMAGE_SKIP_BYTES = 700 * 1024;

export function scaledImageSize(width: number, height: number, maxSide = ACTIVATION_IMAGE_MAX_SIDE) {
  const ratio = Math.min(1, maxSide / Math.max(width, height));
  return { width: Math.round(width * ratio), height: Math.round(height * ratio) };
}

/** Devuelve la foto en JPEG de hasta 1600 px por lado; si no se puede (o no ahorra nada), la original. */
export async function compressActivationImage(file: File): Promise<File> {
  if (file.size <= ACTIVATION_IMAGE_SKIP_BYTES || typeof createImageBitmap !== "function") return file;
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const { width, height } = scaledImageSize(bitmap.width, bitmap.height);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) {
      bitmap.close();
      return file;
    }
    // Fondo blanco: un PNG con transparencia quedaría negro en JPEG.
    context.fillStyle = "#fff";
    context.fillRect(0, 0, width, height);
    context.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", ACTIVATION_IMAGE_QUALITY));
    if (!blob || blob.size >= file.size) return file;
    const name = `${file.name.replace(/\.[^.]+$/, "") || "documento"}.jpg`;
    return new File([blob], name, { type: "image/jpeg", lastModified: Date.now() });
  } catch {
    return file;
  }
}
