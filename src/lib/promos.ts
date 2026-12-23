import type { Category, TiendaCategory } from "../types/product";
import type { ResolvedCartItem } from "./cart";
import { formatPrice } from "./format";

// Promociones reales de la tienda (sincronizado 18/08/2026).
// Los valores por defecto son los de Tienda Nube; desde /admin/precios se
// pueden cambiar y quedan guardados en store_settings.

/** Categorías sobre las que corre el descuento por combo. El mínimo se cuenta
 *  por categoría y por separado: 2 almohadones dan 10% sobre los almohadones,
 *  y 2 packs de individuales dan 10% sobre los individuales. Llevar uno de
 *  cada uno no alcanza — son dos promos que corren en paralelo, no una sola
 *  sobre el carrito entero. */
export const COMBO_CATEGORIES: TiendaCategory[] = ["almohadones", "individuales"];

/** true si a esta categoría le corre el combo. Pliego no entra. Del lado del
 *  servidor manda `v_combo_categories` en recalculate_order_totals. */
export function entraEnCombo(category: Category): category is TiendaCategory {
  return (COMBO_CATEGORIES as Category[]).includes(category);
}

/** Cómo se nombra cada categoría dentro de los textos de la promo.
 *  Los individuales se venden por pack, así que "2 individuales" confundiría:
 *  lo que hay que llevar son dos packs. */
const COMBO_NOUN: Record<TiendaCategory, { singular: string; plural: string }> = {
  almohadones: { singular: "almohadón", plural: "almohadones" },
  individuales: { singular: "pack", plural: "packs" },
  manteles: { singular: "mantel", plural: "manteles" },
  lamparas: { singular: "lámpara", plural: "lámparas" },
};

export const COMBO_PROMO = {
  id: "combo",
  percent: 0.1,
  minQty: 2,
} as const;

export const TRANSFER_PROMO = {
  id: "transferencia",
  label: "10% pagando por transferencia",
  short: "10% por transferencia",
  percent: 0.1,
} as const;

/**
 * Cuotas que ofrece el checkout de Mercado Pago.
 *
 * `sinInteres` son las que absorbe la tienda: se activan en la cuenta de MP
 * (Tu negocio → Costos y cuotas) y acá solo se anuncian. Hoy están en cero —
 * la tienda no las está ofreciendo — así que ningún texto promete "sin
 * interés". Para volver a darlas: activarlas en la cuenta y poner cuántas son
 * en /admin/pagos; los textos se rearman solos.
 * `max` sí es real: es el tope que viaja en la preferencia de pago. Esas
 * cuotas entran por Cuotas Simples, con el costo financiero a cargo del
 * cliente.
 * `minAmount` es el piso que pone Mercado Pago para las cuotas sin interés:
 * por debajo de ese monto, sea el producto o el carrito, no se ofrecen. Solo
 * pesa mientras `sinInteres` sea mayor que cero.
 *
 * Los dos primeros viven en `store_settings.pagos.mercadopago` (`installments`
 * y `maxInstallments`) y los edita el panel; la tienda los lee con
 * `useInstallments`. Los de acá son el respaldo mientras la fila carga o si
 * la lectura falla, y tienen que coincidir con los de la base para que el
 * texto no salte al llegar la respuesta. El piso no está en la base: si
 * Mercado Pago lo cambia, se cambia acá.
 */
// Anotado como `number` a propósito: `INSTALLMENTS` va `as const`, y con el
// literal 0 TypeScript daría por muerta la rama de "sin interés" en cualquier
// texto que se arme a partir de él, y habría que reescribirlo para volver a
// activarla.
const INSTALLMENTS_SIN_INTERES: number = 0;
const INSTALLMENTS_MAX = 6;
const INSTALLMENTS_MIN_AMOUNT = 45000;

export type InstallmentsTexts = {
  /** Titular corto: marquesina, badges, grilla de producto */
  label: string;
  /** Frase completa: carrito, checkout, medios de pago */
  detail: string;
};

/** Cómo anuncia la tienda las cuotas, a partir de cuántas van sin interés y
 *  del tope del checkout. Con `sinInteres` en 0 las frases hablan solo del
 *  tope y de las Cuotas Simples. Es pura a propósito: la tienda la llama con
 *  lo que hay en la base y el panel con el borrador, para mostrar qué va a
 *  decir la tienda antes de guardar. */
export function installmentsTexts({
  sinInteres,
  max,
}: {
  sinInteres: number;
  max: number;
}): InstallmentsTexts {
  const sinInteresDesde = `${sinInteres} cuotas sin interés desde ${formatPrice(
    INSTALLMENTS_MIN_AMOUNT,
  )}`;
  return {
    label: sinInteres ? sinInteresDesde : `Hasta ${max} cuotas con tarjeta`,
    detail: sinInteres
      ? `${sinInteresDesde}, o hasta ${max} con Cuotas Simples`
      : `Hasta ${max} cuotas con tarjeta de crédito, por Cuotas Simples`,
  };
}

/** Los valores del código, con sus textos: el respaldo de `useInstallments` y
 *  la fila `pagos` de `SETTINGS_DEFAULTS`. */
export const INSTALLMENTS = {
  sinInteres: INSTALLMENTS_SIN_INTERES,
  max: INSTALLMENTS_MAX,
  minAmount: INSTALLMENTS_MIN_AMOUNT,
  ...installmentsTexts({
    sinInteres: INSTALLMENTS_SIN_INTERES,
    max: INSTALLMENTS_MAX,
  }),
} as const;

/** Configuración editable de las dos promos automáticas. Los porcentajes van
 *  en enteros (10 = 10%), igual que se cargan en el panel. */
export type PromoConfig = {
  combo: { enabled: boolean; percent: number; minQty: number };
  transferencia: { enabled: boolean; percent: number };
};

export const DEFAULT_PROMOS: PromoConfig = {
  combo: {
    enabled: true,
    percent: Math.round(COMBO_PROMO.percent * 100),
    minQty: COMBO_PROMO.minQty,
  },
  transferencia: {
    enabled: true,
    percent: Math.round(TRANSFER_PROMO.percent * 100),
  },
};

/** Cómo se anuncia la promo antes de que entre: marquesina y avisos. Nombra
 *  todas las categorías que la tienen, así el texto no promete de más ni de
 *  menos aunque mañana cambien las categorías o el mínimo. */
export function comboLabel(config: PromoConfig): string {
  const partes = COMBO_CATEGORIES.map(
    (category) => `${config.combo.minQty} ${COMBO_NOUN[category].plural}`,
  );
  return `${config.combo.percent}% llevando ${partes.join(" o ")}`;
}

/** Versión corta para el badge de la grilla de productos. */
export function comboBadge(config: PromoConfig): string {
  return `${config.combo.percent}% llevando ${config.combo.minQty}`;
}

/** Frase para la ficha de producto, nombrando solo su categoría.
 *  null = a este producto no le corre la promo. */
export function comboBanner(
  category: Category,
  config: PromoConfig,
): string | null {
  if (!config.combo.enabled || !entraEnCombo(category)) return null;
  const { plural } = COMBO_NOUN[category];
  return `Llevando ${config.combo.minQty} ${plural} o más, ${config.combo.percent}% de descuento`;
}

/** Los combos armados (Rincón Azul, Rincón Rojo…) ya traen su descuento en el
 *  precio, así que el 10% por transferencia no se les suma (decisión del
 *  01/12/2026). Se reconocen por el slug `combo-`. Del lado del servidor manda
 *  la misma regla en recalculate_order_totals. */
export function esComboArmado(slug: string): boolean {
  return slug.startsWith("combo-");
}

export function transferLabel(config: PromoConfig): string {
  return `${config.transferencia.percent}% pagando por transferencia`;
}

/** Precio de una unidad pagando por transferencia, para la grilla y la ficha.
 *  Redondea igual que `bestDiscount`, así lo que se anuncia es lo que después
 *  cobra el checkout. null = la promo está apagada. */
export function precioPorTransferencia(
  product: { price: number; slug: string },
  config: PromoConfig,
): number | null {
  if (!config.transferencia.enabled || config.transferencia.percent <= 0) {
    return null;
  }
  if (esComboArmado(product.slug)) return null;
  const { price } = product;
  return price - Math.round(price * (config.transferencia.percent / 100));
}

export type AppliedDiscount = {
  id: string;
  label: string;
  /** Monto en ARS a restar del subtotal */
  amount: number;
};

/** Base de cálculo de la promo: el mínimo de unidades dentro de una misma
 *  categoría, contado categoría por categoría (así llevar 1 almohadón + 1 pack
 *  de individuales no alcanza). Devuelve también en cuáles entró, para poder
 *  decirle a la clienta exactamente por qué se le aplicó. */
function comboDiscount(
  items: ResolvedCartItem[],
  config: PromoConfig,
): { amount: number; categories: TiendaCategory[] } {
  if (!config.combo.enabled) return { amount: 0, categories: [] };
  let amount = 0;
  const categories: TiendaCategory[] = [];
  for (const category of COMBO_CATEGORIES) {
    const rows = items.filter((i) => i.product.category === category);
    const qty = rows.reduce((sum, i) => sum + i.qty, 0);
    if (qty < config.combo.minQty) continue;
    const base = rows.reduce((sum, i) => sum + i.product.price * i.qty, 0);
    amount += Math.round(base * (config.combo.percent / 100));
    categories.push(category);
  }
  return { amount, categories };
}

/** Cuánto falta para que entre la promo combo, para la primera categoría del
 *  carrito que todavía no llegó al mínimo (null = ya entró en todas o no aplica).
 *  El sustantivo ya viene en el número que corresponde, así quien lo muestra no
 *  tiene que pluralizar a mano. */
export function comboFaltan(
  items: ResolvedCartItem[],
  config: PromoConfig = DEFAULT_PROMOS,
): { noun: string; faltan: number } | null {
  if (!config.combo.enabled) return null;
  for (const category of COMBO_CATEGORIES) {
    const qty = items
      .filter((i) => i.product.category === category)
      .reduce((sum, i) => sum + i.qty, 0);
    if (qty === 0) continue;
    const faltan = Math.max(0, config.combo.minQty - qty);
    if (faltan > 0) {
      const noun = COMBO_NOUN[category];
      return { noun: faltan === 1 ? noun.singular : noun.plural, faltan };
    }
  }
  return null;
}

/**
 * En Tienda Nube la promo por combo no se combina con otras, así que nunca
 * sumamos las dos: aplicamos la que más le conviene al cliente.
 * `pagaPorTransferencia` habilita la segunda opción.
 */
export function bestDiscount(
  items: ResolvedCartItem[],
  subtotal: number,
  pagaPorTransferencia: boolean,
  config: PromoConfig = DEFAULT_PROMOS,
): AppliedDiscount | null {
  const candidates: AppliedDiscount[] = [];

  // La etiqueta nombra solo las categorías por las que el descuento entró de
  // verdad: en el resumen del pedido tiene que decir por qué se aplicó, no
  // repetir el anuncio general de la promo.
  const combo = comboDiscount(items, config);
  if (combo.amount > 0) {
    const partes = combo.categories.map(
      (category) => `${config.combo.minQty} ${COMBO_NOUN[category].plural}`,
    );
    candidates.push({
      id: COMBO_PROMO.id,
      label: `${config.combo.percent}% llevando ${partes.join(" y ")}`,
      amount: combo.amount,
    });
  }

  // La transferencia descuenta sobre todo menos los combos armados, que ya
  // vienen rebajados.
  const baseTransferencia = items
    .filter((i) => !esComboArmado(i.product.slug))
    .reduce((sum, i) => sum + i.product.price * i.qty, 0);
  if (
    pagaPorTransferencia &&
    config.transferencia.enabled &&
    subtotal > 0 &&
    baseTransferencia > 0
  ) {
    candidates.push({
      id: TRANSFER_PROMO.id,
      label: transferLabel(config),
      amount: Math.round(
        baseTransferencia * (config.transferencia.percent / 100),
      ),
    });
  }

  if (candidates.length === 0) return null;
  return candidates.reduce((best, c) => (c.amount > best.amount ? c : best));
}

/**
 * Qué decir del descuento por transferencia en ESTE carrito. No calcula nada:
 * compara el descuento que se aplica pagando por transferencia con el que se
 * aplica pagando de otra forma —los dos salen de `bestDiscount`, y en el
 * checkout pasan además por el cupón—. Solo se promete si el total baja.
 * null = la promo está apagada y no hay nada que decir.
 */
export function avisoTransferencia(
  items: ResolvedCartItem[],
  conTransferencia: AppliedDiscount | null,
  sinTransferencia: AppliedDiscount | null,
  config: PromoConfig,
): { conviene: boolean; texto: string } | null {
  const { enabled, percent } = config.transferencia;
  if (!enabled || percent <= 0) return null;

  const yaDescontado = sinTransferencia?.amount ?? 0;
  if ((conTransferencia?.amount ?? 0) <= yaDescontado) {
    return {
      conviene: false,
      texto: `El ${percent}% por transferencia no se suma a otros descuentos.`,
    };
  }

  // Conviene, pero no siempre es un 10% entero sobre lo que se ve en pantalla.
  const aclaraciones = [
    items.some((i) => esComboArmado(i.product.slug)) &&
      "los combos ya vienen rebajados",
    yaDescontado > 0 && "en lugar del descuento que ya tenés",
  ].filter(Boolean);
  return {
    conviene: true,
    texto: `Pagando por transferencia, ${percent}% off${
      aclaraciones.length ? ` (${aclaraciones.join("; ")})` : ""
    }.`,
  };
}
