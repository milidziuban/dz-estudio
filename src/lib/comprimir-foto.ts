/** Lado más largo con el que se guarda una foto. La ficha la muestra a ~600 px
 *  en escritorio: 1600 alcanza para pantallas de alta densidad y para el zoom
 *  del celular, y deja cada foto en ~100–250 KB. */
const LADO_MAXIMO = 1600;
const CALIDAD = 0.82;

/**
 * Pasa una foto a webp y la achica a 1600 px de lado, en el navegador.
 *
 * Por qué existe: el panel subía el archivo tal cual. Una foto del celular o
 * una exportación de Canva llegaba a 2,6 MB y la tienda la mostraba en una
 * card de 264 px: la home bajaba 8,7 MB de imágenes (V2, revisión del 01/12).
 *
 * Si el navegador no puede leer el archivo, o el resultado pesa más que el
 * original (una foto que ya venía bien comprimida), devuelve el original.
 * La transparencia de los PNG recortados se conserva: webp la soporta.
 */
export async function comprimirFoto(file: File): Promise<File> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return file;
  }

  const escala = Math.min(1, LADO_MAXIMO / Math.max(bitmap.width, bitmap.height));
  const ancho = Math.round(bitmap.width * escala);
  const alto = Math.round(bitmap.height * escala);

  const canvas = document.createElement("canvas");
  canvas.width = ancho;
  canvas.height = alto;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    bitmap.close();
    return file;
  }
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, 0, 0, ancho, alto);
  bitmap.close();

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/webp", CALIDAD),
  );
  // Safari viejo no sabe escribir webp y devuelve un PNG: ahí no conviene.
  if (!blob || blob.type !== "image/webp" || blob.size >= file.size) {
    return file;
  }

  const base = file.name.replace(/\.[^.]+$/, "");
  return new File([blob], `${base}.webp`, { type: "image/webp" });
}
