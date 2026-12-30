import type { Category, ColorToken, Product } from "../types/product";
import { productoAgotado } from "./stock";

/** Un estante de la home: un título y los productos que van ahí. */
export type Grupo = {
  id: string;
  /** Primera parte del titular, en sans */
  titulo: string;
  /** La palabra en Instrument Serif italic */
  acento: string;
  /** Clase del color del acento (siempre la variante -ink) */
  acentoClase: string;
  productos: Product[];
};

// ── Por color ──────────────────────────────────────────────────────────────
//
// Cada producto va a un solo grupo, según su primer color cargado en el panel
// que no sea crema (la crema es el fondo de casi todo y no define nada).
// Si un producto cae en el grupo equivocado, se arregla en /admin/productos
// cambiando el orden de sus colores, no acá.

type FamiliaColor = "azules" | "rojos" | "blanco-y-negro";

const FAMILIA: Record<ColorToken, FamiliaColor> = {
  celeste: "azules",
  verde: "azules",
  petroleo: "azules",
  lila: "azules",
  pink: "rojos",
  orange: "rojos",
  amarillo: "rojos",
  ink: "blanco-y-negro",
  cream: "blanco-y-negro",
};

function familiaDe(product: Product): FamiliaColor {
  const principal = product.colors.find((c) => c !== "cream") ?? "cream";
  return FAMILIA[principal];
}

// ── Por ambiente ───────────────────────────────────────────────────────────
//
// Por categoría. Las lámparas (y los combos Rincón, que están cargados como
// lámparas) van con el sillón: son el rincón de leer, no la mesa.

type Ambiente = "sillon" | "mesa";

// Pliego no va en ningún estante de la home: tiene su propia página.
const AMBIENTE: Record<Category, Ambiente | "fuera"> = {
  almohadones: "sillon",
  lamparas: "sillon",
  individuales: "mesa",
  manteles: "mesa",
  pliego: "fuera",
};

/** Respeta el orden del panel, pero lo agotado va al final del estante. */
function conStockPrimero(productos: Product[]): Product[] {
  return [
    ...productos.filter((p) => !productoAgotado(p)),
    ...productos.filter((p) => productoAgotado(p)),
  ];
}

function armar(
  productos: Product[],
  definiciones: Omit<Grupo, "productos">[],
  clave: (p: Product) => string,
): Grupo[] {
  return definiciones
    .map((def) => ({
      ...def,
      productos: conStockPrimero(productos.filter((p) => clave(p) === def.id)),
    }))
    .filter((g) => g.productos.length > 0);
}

export function gruposPorColor(productos: Product[]): Grupo[] {
  return armar(
    productos,
    [
      // Rojos primero: la foto del hero es azul y así la home no repite color.
      { id: "rojos", titulo: "En", acento: "rojos y rosas", acentoClase: "text-frambuesa" },
      { id: "azules", titulo: "En", acento: "azules", acentoClase: "text-celeste-ink" },
      { id: "blanco-y-negro", titulo: "En", acento: "blanco y negro", acentoClase: "text-ink" },
    ],
    familiaDe,
  );
}

export function gruposPorAmbiente(productos: Product[]): Grupo[] {
  return armar(
    productos,
    [
      { id: "sillon", titulo: "Para el", acento: "sillón", acentoClase: "text-orange-ink" },
      { id: "mesa", titulo: "Para la", acento: "mesa", acentoClase: "text-verde-ink" },
    ],
    (p) => AMBIENTE[p.category],
  );
}

// ── Regalos de diciembre ───────────────────────────────────────────────────
//
// Los rangos se arman con el precio del panel: si un precio cambia, el
// producto cambia de rango solo. Lo agotado no entra, y los combos (slug
// "combo-") tampoco: van en su propia sección (`combosDisponibles`).

export const REGALOS = {
  /** La sección se ve entre estas fechas (inclusive), hora de Argentina. */
  desde: "2026-12-01",
  hasta: "2026-12-24",
  /** Topes de los dos primeros rangos */
  topeChico: 10000,
  topeMedio: 30000,
} as const;

/** "AAAA-MM-DD" de hoy en Argentina, para comparar con las fechas de arriba. */
export function hoyEnArgentina(ahora = new Date()): string {
  return ahora.toLocaleDateString("en-CA", {
    timeZone: "America/Argentina/Buenos_Aires",
  });
}

export function regalosVisibles(hoy = hoyEnArgentina()): boolean {
  return hoy >= REGALOS.desde && hoy <= REGALOS.hasta;
}


export function esCombo(product: Product): boolean {
  return product.slug.startsWith("combo-");
}

export function gruposDeRegalo(productos: Product[]): Grupo[] {
  const sueltos = productos.filter((p) => !productoAgotado(p) && !esCombo(p));
  const porPrecio = (a: Product, b: Product) => a.price - b.price;

  return [
    {
      id: "hasta-chico",
      titulo: "Hasta",
      acento: `$${REGALOS.topeChico.toLocaleString("es-AR")}`,
      acentoClase: "text-orange-ink",
      productos: sueltos.filter((p) => p.price <= REGALOS.topeChico).sort(porPrecio),
    },
    {
      id: "hasta-medio",
      titulo: "Hasta",
      acento: `$${REGALOS.topeMedio.toLocaleString("es-AR")}`,
      acentoClase: "text-frambuesa",
      productos: sueltos
        .filter((p) => p.price > REGALOS.topeChico && p.price <= REGALOS.topeMedio)
        .sort(porPrecio),
    },
  ].filter((g) => g.productos.length > 0);
}

/** Los combos armados (slug `combo-`), con stock, del más barato al más caro.
 *  Tienen su propia sección en la home, entre el catálogo y los regalos. */
export function combosDisponibles(productos: Product[]): Product[] {
  return productos
    .filter((p) => esCombo(p) && !productoAgotado(p))
    .sort((a, b) => a.price - b.price);
}
