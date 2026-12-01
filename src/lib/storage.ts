import { supabase } from "./supabase";
import { slugify } from "./admin";
import { comprimirFoto } from "./comprimir-foto";

/** Extensiones que aceptamos: todo lo que los navegadores muestran bien. */
const ALLOWED = /\.(webp|jpe?g|png|avif)$/i;
const MAX_BYTES = 5 * 1024 * 1024;

/**
 * Sube una foto a un bucket público y devuelve su URL.
 *
 * Antes de subirla la pasa a webp de 1600 px (ver `comprimirFoto`): el límite
 * de 5 MB se mide después, así que una foto grande del celular entra igual.
 *
 * El nombre es `nombre` si viene (el slug del producto) o el del archivo, más
 * un timestamp: dos fotos no se pisan y la URL nueva no queda cacheada con la
 * imagen vieja. Con el slug, la URL dice qué producto es y no de dónde salió
 * la foto ("gemini-generated-image…", "whatsapp-image…").
 */
async function uploadImage(
  bucket: string,
  original: File,
  nombre?: string,
): Promise<string> {
  if (!ALLOWED.test(original.name)) {
    throw new Error("Formato no soportado. Usá webp, jpg, png o avif.");
  }
  const file = await comprimirFoto(original);
  if (file.size > MAX_BYTES) {
    throw new Error("La foto pesa más de 5 MB. Comprimila antes de subirla.");
  }

  const extension = file.name.slice(file.name.lastIndexOf(".")).toLowerCase();
  const base =
    slugify(nombre ?? "") ||
    slugify(file.name.slice(0, file.name.lastIndexOf("."))) ||
    "foto";
  const path = `${base}-${Date.now()}${extension}`;

  const { error } = await supabase.storage.from(bucket).upload(path, file, {
    cacheControl: "31536000",
    upsert: false,
  });
  if (error) throw error;

  const { data } = supabase.storage.from(bucket).getPublicUrl(path);
  return data.publicUrl;
}

/** Foto de ficha de producto. Bucket `productos`, la ve la tienda. Con el
 *  slug, el archivo se llama como el producto. */
export function uploadProductImage(file: File, slug?: string): Promise<string> {
  return uploadImage("productos", file, slug);
}

/** Foto del calendario de contenido: la que todavía no se subió a Instagram.
 *  Va en su propio bucket para poder limpiar el mes cerrado sin tocar las
 *  fotos del catálogo. */
export function uploadContentImage(file: File): Promise<string> {
  return uploadImage("contenido", file);
}
