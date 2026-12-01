export type ColorToken =
  | "pink"
  | "orange"
  | "celeste"
  | "verde"
  | "lila"
  | "petroleo"
  | "amarillo"
  | "ink"
  | "cream";

/** Las categorías que se ven en /tienda. Manteles se sumó el 06/11/2026;
 *  Lámparas, el 27/11/2026. */
export type TiendaCategory =
  | "almohadones"
  | "individuales"
  | "manteles"
  | "lamparas";

/** Pliego, la línea de escritorio, vive aparte: tiene su página (/pliego) y
 *  no aparece en /tienda, en la grilla de la home ni en el combo. */
export type Category = TiendaCategory | "pliego";

export type ProductImage = {
  /** Foto real del catálogo, servida desde /public/productos */
  src: string;
  /** `contain` para los recortes sobre fondo blanco, `cover` para las fotos ambientadas */
  fit: "cover" | "contain";
  /** Color de fondo detrás de la foto (solo tiene efecto con `contain`) */
  background?: ColorToken;
};

/** Opción de un producto con variantes (ej. color), tal como está cargada en Tienda Nube. */
export type ProductVariant = {
  id: string;
  label: string;
  color: ColorToken;
  /** false = esta variante puntual no tiene stock. Ausente = disponible. */
  inStock?: boolean;
  /** Unidades que quedan de esta variante. null/ausente = sin control de
   *  stock. Viaja a la tienda para poder topear la cantidad que se pide. */
  stock?: number | null;
};

export type Product = {
  /** ID de Tienda Nube. Es creciente en el tiempo: sirve para ordenar por novedades. */
  id: number;
  slug: string;
  name: string;
  category: Category;
  colors: ColorToken[];
  /** Precio en ARS */
  price: number;
  description: string;
  medidas: string;
  peso?: string;
  /** Peso real en gramos, para cotizar el envío. Sin cargar, se usa el default del panel. */
  pesoGramos?: number;
  material?: string;
  cuidados?: string;
  /** Solo en los productos que tienen variantes cargadas en Tienda Nube */
  variants?: ProductVariant[];
  /** Unidades que quedan cuando el producto NO tiene variantes; con
   *  variantes el stock se controla por variante. null/ausente = sin
   *  control de stock. */
  stock?: number | null;
  images: ProductImage[];
  inStock: boolean;
  /** false = oculto: la base solo se lo devuelve a la cuenta admin, que lo ve
   *  en la tienda para revisarlo antes de publicarlo. Ausente = visible. */
  visible?: boolean;
};
