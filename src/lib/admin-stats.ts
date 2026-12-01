import type { TrendPoint } from "../components/admin/TrendChart";
import {
  dayKey,
  daysSince,
  envioQuePoneLaTienda,
  formatDayMonth,
  isPaid,
  orderRevenue,
  rangeDays,
  rangeStart,
  type RangeId,
} from "./admin";
import type {
  AdminProduct,
  Customer,
  Order,
  PageView,
  StockMovimiento,
  StoreEvent,
} from "../types/admin";
import { DEVICE_LABEL, clasificarOrigen } from "./origen";

// ── Períodos ──────────────────────────────────────────────────

export type Period = {
  from: Date;
  to: Date;
  /** Período inmediatamente anterior, para comparar. null en "Todo". */
  prevFrom: Date | null;
  prevTo: Date | null;
};

/** Bordes del rango elegido. En "Todo" arranca en la primera actividad real. */
export function periodFor(
  range: RangeId,
  orders: Order[],
  visits: PageView[],
): Period {
  const to = new Date();

  const start = rangeStart(range);
  if (start) {
    // El período anterior tiene exactamente la misma cantidad de días y termina
    // justo antes del actual: los días se cuentan del rango, no del reloj, para
    // que la comparación no se corra según la hora en que se abre el panel.
    const days = rangeDays(range)!;
    const prevTo = new Date(start.getTime() - 1);
    const prevFrom = new Date(start);
    prevFrom.setDate(prevFrom.getDate() - days);
    return { from: start, to, prevFrom, prevTo };
  }

  const dates = [
    ...orders.map((order) => new Date(order.createdAt).getTime()),
    ...visits.map((visit) => new Date(visit.createdAt).getTime()),
  ];
  const from = dates.length ? new Date(Math.min(...dates)) : new Date();
  from.setHours(0, 0, 0, 0);
  return { from, to, prevFrom: null, prevTo: null };
}

// ── Series para el gráfico ────────────────────────────────────

export type Bucket = "hour" | "day" | "week" | "month";

/** Con más de mes y medio, un día por barra no se lee: agrupamos. Y en un
 *  solo día pasa al revés: una barra sola no dice nada, así que se abre por
 *  hora, que es donde se ve a qué hora pegó el posteo. */
export function bucketFor(from: Date, to: Date): Bucket {
  const days = (to.getTime() - from.getTime()) / (24 * 60 * 60 * 1000);
  if (days <= 2) return "hour";
  if (days <= 45) return "day";
  if (days <= 200) return "week";
  return "month";
}

/** Inicio del bucket al que cae una fecha. Es la clave con la que se agrupa. */
export function bucketStart(date: Date, bucket: Bucket): Date {
  const out = new Date(date);
  // La hora se conserva solo en el bucket por hora; el resto arranca a las 00.
  if (bucket === "hour") {
    out.setMinutes(0, 0, 0);
    return out;
  }
  out.setHours(0, 0, 0, 0);
  if (bucket === "week") {
    // Semanas de lunes a domingo (getDay: 0 = domingo)
    const weekday = (out.getDay() + 6) % 7;
    out.setDate(out.getDate() - weekday);
  }
  if (bucket === "month") out.setDate(1);
  return out;
}

/** Clave con la que se agrupa una fecha ya llevada al inicio de su bucket.
 *  Por hora el día no alcanza: sin el sufijo, las 24 barras de hoy caerían
 *  todas en la misma. */
export function bucketKey(date: Date, bucket: Bucket): string {
  const base = dayKey(date);
  return bucket === "hour"
    ? `${base}T${String(date.getHours()).padStart(2, "0")}`
    : base;
}

const monthFormatter = new Intl.DateTimeFormat("es-AR", {
  month: "short",
  year: "2-digit",
});

function bucketLabel(date: Date, bucket: Bucket): string {
  if (bucket === "month") return monthFormatter.format(date);
  // "14 h" y no "14:00": el bucket es la hora entera, no un instante.
  if (bucket === "hour") return `${date.getHours()} h`;
  return formatDayMonth(date);
}

export type SeriesEntry = { date: Date; value: number };

/** Serie completa del período: los buckets sin actividad quedan en cero. */
export function buildSeries(
  entries: SeriesEntry[],
  period: Period,
  bucket: Bucket,
): TrendPoint[] {
  const points = new Map<string, TrendPoint>();

  const cursor = bucketStart(period.from, bucket);
  const end = bucketStart(period.to, bucket);
  while (cursor <= end) {
    const key = bucketKey(cursor, bucket);
    points.set(key, { key, label: bucketLabel(cursor, bucket), value: 0 });
    if (bucket === "hour") cursor.setHours(cursor.getHours() + 1);
    else if (bucket === "day") cursor.setDate(cursor.getDate() + 1);
    else if (bucket === "week") cursor.setDate(cursor.getDate() + 7);
    else cursor.setMonth(cursor.getMonth() + 1);
  }

  for (const entry of entries) {
    const key = bucketKey(bucketStart(entry.date, bucket), bucket);
    const point = points.get(key);
    if (point) point.value += entry.value;
  }

  return [...points.values()];
}

// ── KPIs ──────────────────────────────────────────────────────

export type Kpis = {
  /** Solo órdenes pagadas, y sin la plata del envío (ver `orderRevenue`) */
  facturacion: number;
  /** Lo cobrado de envío en el período: no es facturación, se muestra aparte */
  envios: number;
  ventas: number;
  /** Facturación sobre ventas: también sin envío, para que sea comparable */
  ticket: number;
  unidades: number;
  visitas: number;
  sesiones: number;
  /** ventas / sesiones, en % */
  conversion: number;
  pendientes: number;
};

function inRange(iso: string, from: Date | null, to: Date | null): boolean {
  const time = new Date(iso).getTime();
  if (from && time < from.getTime()) return false;
  if (to && time > to.getTime()) return false;
  return true;
}

export function ordersIn(
  orders: Order[],
  from: Date | null,
  to: Date | null,
): Order[] {
  return orders.filter((order) => inRange(order.createdAt, from, to));
}

export function visitsIn(
  visits: PageView[],
  from: Date | null,
  to: Date | null,
): PageView[] {
  return visits.filter((visit) => inRange(visit.createdAt, from, to));
}

export function eventsIn(
  events: StoreEvent[],
  from: Date | null,
  to: Date | null,
): StoreEvent[] {
  return events.filter((event) => inRange(event.createdAt, from, to));
}

// ── Embudo ────────────────────────────────────────────────────

export type FunnelStep = {
  id: string;
  label: string;
  /** Cuántas llegaron hasta acá */
  count: number;
  /** % sobre el paso anterior. null en el primero. */
  desdeElAnterior: number | null;
  /** % sobre el primer paso */
  desdeElInicio: number;
  /** Qué se está contando, cuando no es obvio */
  nota?: string;
};

/**
 * El camino completo, contado por sesión: cuántas entraron, cuántas abrieron
 * una ficha, cuántas agregaron al carrito, cuántas empezaron el checkout.
 *
 * El último paso es el único que no se cuenta por sesión: las órdenes no
 * guardan el id de sesión, así que son órdenes cobradas del período y no
 * "sesiones que compraron". La diferencia importa cuando alguien compra dos
 * veces en la misma visita —suma dos— o cuando cierra y vuelve más tarde.
 */
export function funnelFor(
  visits: PageView[],
  events: StoreEvent[],
  orders: Order[],
): FunnelStep[] {
  const sesiones = new Set(visits.map((visit) => visit.sessionId));
  const fichas = new Set(
    visits
      .filter((visit) => productSlugFromPath(visit.path) !== null)
      .map((visit) => visit.sessionId),
  );
  const sesionesDe = (kind: StoreEvent["kind"]) =>
    new Set(
      events.filter((event) => event.kind === kind).map((e) => e.sessionId),
    );

  const sesionesDeStep = (prefijo: string) =>
    new Set(
      events
        .filter(
          (event) =>
            event.kind === "checkout_step" &&
            (event.detail ?? "").startsWith(prefijo),
        )
        .map((e) => e.sessionId),
    );

  // Los tres pasos de adentro del checkout se miden desde el 30/10/2026. En
  // un período que no tiene ninguno —todo anterior a esa fecha— no se
  // muestran, para no dibujar un embudo que cae a cero y vuelve a subir.
  const pasoEnvio = sesionesDeStep("envio").size;
  const pasoPago = sesionesDeStep("pago").size;
  const confirmados = sesionesDe("order_created").size;
  const hayPasosDeCheckout = pasoEnvio + pasoPago + confirmados > 0;

  const crudos: Omit<FunnelStep, "desdeElAnterior" | "desdeElInicio">[] = [
    { id: "sesiones", label: "Entraron a la tienda", count: sesiones.size },
    { id: "ficha", label: "Abrieron una ficha", count: fichas.size },
    {
      id: "carrito",
      label: "Agregaron al carrito",
      count: sesionesDe("add_to_cart").size,
    },
    {
      id: "checkout",
      label: "Empezaron el checkout",
      count: sesionesDe("begin_checkout").size,
    },
    ...(hayPasosDeCheckout
      ? [
          { id: "envio", label: "Completaron sus datos", count: pasoEnvio },
          { id: "pago", label: "Eligieron el envío", count: pasoPago },
          { id: "pedido", label: "Confirmaron el pedido", count: confirmados },
        ]
      : []),
    {
      id: "compra",
      label: "Compraron",
      count: orders.filter(isPaid).length,
      nota: "órdenes cobradas, no sesiones",
    },
  ];

  const inicio = crudos[0].count;
  return crudos.map((paso, i) => {
    const anterior = i === 0 ? null : crudos[i - 1].count;
    return {
      ...paso,
      desdeElAnterior:
        anterior === null || anterior === 0
          ? null
          : (paso.count / anterior) * 100,
      desdeElInicio: inicio === 0 ? 0 : (paso.count / inicio) * 100,
    };
  });
}

/**
 * Qué se agrega al carrito y no se termina comprando, por producto.
 *
 * Se cuenta en sesiones y no en unidades: dos clicks en la misma visita son
 * una sola persona dudando, no dos. Sirve para separar el producto que no
 * gusta —nadie lo agrega— del que sí gusta pero algo lo frena después: el
 * precio, el envío, el stock.
 */
export function abandonoPorProducto(
  events: StoreEvent[],
  orders: Order[],
): { slug: string; agregados: number; vendidos: number }[] {
  const sesionesPorSlug = new Map<string, Set<string>>();
  for (const event of events) {
    if (event.kind !== "add_to_cart" || !event.slug) continue;
    const set = sesionesPorSlug.get(event.slug) ?? new Set<string>();
    set.add(event.sessionId);
    sesionesPorSlug.set(event.slug, set);
  }

  const vendidosPorSlug = new Map<string, number>();
  for (const order of orders.filter(isPaid)) {
    for (const item of order.items) {
      vendidosPorSlug.set(item.slug, (vendidosPorSlug.get(item.slug) ?? 0) + 1);
    }
  }

  return [...sesionesPorSlug.entries()]
    .map(([slug, sesiones]) => ({
      slug,
      agregados: sesiones.size,
      vendidos: vendidosPorSlug.get(slug) ?? 0,
    }))
    .sort((a, b) => b.agregados - a.agregados);
}

export function kpisFor(orders: Order[], visits: PageView[]): Kpis {
  const pagadas = orders.filter(isPaid);
  const facturacion = pagadas.reduce(
    (total, order) => total + orderRevenue(order),
    0,
  );
  const envios = pagadas.reduce((total, order) => total + order.shippingCost, 0);
  const unidades = pagadas.reduce(
    (total, order) =>
      total + order.items.reduce((sum, item) => sum + item.qty, 0),
    0,
  );
  const sesiones = new Set(visits.map((visit) => visit.sessionId)).size;

  return {
    facturacion,
    envios,
    ventas: pagadas.length,
    ticket: pagadas.length ? Math.round(facturacion / pagadas.length) : 0,
    unidades,
    visitas: visits.length,
    sesiones,
    conversion: sesiones ? (pagadas.length / sesiones) * 100 : 0,
    pendientes: orders.filter((order) => order.status === "pending").length,
  };
}

// ── Ganancia ──────────────────────────────────────────────────

export type Profit = {
  /** Facturación sin envío de las órdenes cobradas */
  revenue: number;
  /** Costo de materiales de las unidades vendidas que tienen costo cargado */
  cost: number;
  /** Lo que la tienda puso de envío: costo real − envío cobrado, sumado sobre
   *  las órdenes que salieron por transportista (ver `envioQuePoneLaTienda`) */
  shipping: number;
  /** Cuántas órdenes cobradas se despacharon, con o sin envío gratis */
  shippedOrders: number;
  /** revenue − cost − shipping */
  profit: number;
  /** Ganancia sobre facturación, en % */
  margin: number;
  /** Unidades vendidas sin costo cargado: el costo real es mayor que `cost` */
  unitsWithoutCost: number;
  /** Y de qué productos son, para poder decir cuáles faltan cargar */
  productsWithoutCost: string[];
};

/**
 * Ganancia del período: facturación menos el costo de materiales de lo que se
 * vendió, menos lo que la tienda puso de envío. La mano de obra no entra — la
 * decisión está fechada en el vault.
 *
 * El envío se resta con el costo real y no con el 30% que el precio aparta
 * para pagarlo (`precios.envioEnPrecioPercent`): ese porcentaje es una
 * reserva, y restar las dos cosas sería contar el envío dos veces. Así, en
 * una orden con retiro la reserva queda como ganancia —nadie la gastó—, y en
 * una con cupón de envío gratis se descuenta el costo real entero. `/admin/precios`
 * hace la cuenta por producto y por eso aparta la reserva; esta es sobre lo
 * que pasó de verdad.
 *
 * Dos límites que la tarjeta tiene que decir en pantalla:
 *
 * - El costo es el **de hoy**, no el que tenía el producto el día de la venta.
 *   Las órdenes guardan el precio cobrado pero no el costo, así que si mañana
 *   sube la tela, la ganancia de las ventas viejas se recalcula con el costo
 *   nuevo.
 * - Un producto sin costo cargado cuenta como costo cero, así que infla la
 *   ganancia. Por eso se devuelven las unidades y los nombres involucrados.
 */
export function profitFor(
  orders: Order[],
  products: AdminProduct[],
  costoRealEnvio: number,
): Profit {
  const costBySlug = new Map(
    products.map((product) => [product.slug, product.cost]),
  );

  let revenue = 0;
  let cost = 0;
  let shipping = 0;
  let shippedOrders = 0;
  let unitsWithoutCost = 0;
  // slug → nombre, para no repetir el mismo producto en el aviso
  const sinCosto = new Map<string, string>();

  for (const order of orders.filter(isPaid)) {
    revenue += orderRevenue(order);
    if (order.shippingMethod !== "retiro") shippedOrders += 1;
    shipping += envioQuePoneLaTienda(order, costoRealEnvio);
    for (const item of order.items) {
      // `undefined` = el producto ya no está en el catálogo; `null` = está
      // pero nunca se le cargó el costo. Las dos cosas se avisan igual.
      const unitCost = costBySlug.get(item.slug);
      if (unitCost === undefined || unitCost === null) {
        unitsWithoutCost += item.qty;
        sinCosto.set(item.slug, item.name);
        continue;
      }
      cost += unitCost * item.qty;
    }
  }

  // Los costos se cargan a mano y pueden traer decimales; los precios no.
  // Redondear acá evita que la tarjeta muestre $9.149,999999.
  cost = Math.round(cost);
  const profit = revenue - cost - shipping;

  return {
    revenue,
    cost,
    shipping,
    shippedOrders,
    profit,
    margin: revenue ? (profit / revenue) * 100 : 0,
    unitsWithoutCost,
    productsWithoutCost: [...sinCosto.values()],
  };
}

// ── Mes a mes ─────────────────────────────────────────────────

export type MesResumen = {
  /** YYYY-MM */
  key: string;
  /** "oct 26" */
  label: string;
  desde: Date;
  hasta: Date;
  /** El mes calendario que está corriendo: sus números todavía no cierran */
  enCurso: boolean;
  ventas: number;
  unidades: number;
  sesiones: number;
  /** ventas / sesiones, en % */
  conversion: number;
  ganancia: Profit;
};

/**
 * Un renglón por mes calendario, desde el primer mes con actividad hasta el
 * actual. Es la vista de "cierre": cuánto entró, cuánto quedó y si la meta se
 * cumplió, sin tener que ir eligiendo rangos de a uno.
 *
 * Mismas reglas que Inicio: facturación sin envío, solo órdenes cobradas,
 * ganancia con el costo de materiales de hoy y el envío que puso la tienda.
 */
export function resumenMensual(
  orders: Order[],
  visits: PageView[],
  products: AdminProduct[],
  costoRealEnvio: number,
  now: Date = new Date(),
): MesResumen[] {
  const fechas = [
    ...orders.map((o) => new Date(o.createdAt).getTime()),
    ...visits.map((v) => new Date(v.createdAt).getTime()),
  ];
  if (fechas.length === 0) return [];

  const cursor = new Date(Math.min(...fechas));
  cursor.setDate(1);
  cursor.setHours(0, 0, 0, 0);

  const meses: MesResumen[] = [];
  while (cursor <= now) {
    const desde = new Date(cursor);
    const hasta = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1);
    hasta.setMilliseconds(-1);

    const delMes = ordersIn(orders, desde, hasta);
    const pagadas = delMes.filter(isPaid);
    const sesiones = new Set(
      visitsIn(visits, desde, hasta).map((v) => v.sessionId),
    ).size;

    meses.push({
      key: `${desde.getFullYear()}-${String(desde.getMonth() + 1).padStart(2, "0")}`,
      label: monthFormatter.format(desde),
      desde,
      hasta,
      enCurso: now >= desde && now <= hasta,
      ventas: pagadas.length,
      unidades: pagadas.reduce(
        (total, o) => total + o.items.reduce((sum, item) => sum + item.qty, 0),
        0,
      ),
      sesiones,
      conversion: sesiones ? (pagadas.length / sesiones) * 100 : 0,
      ganancia: profitFor(delMes, products, costoRealEnvio),
    });

    cursor.setMonth(cursor.getMonth() + 1);
  }
  return meses;
}

/**
 * A qué número cierra el mes si sigue al mismo ritmo: lo hecho hasta hoy,
 * repartido por los días que pasaron, por los días que tiene el mes. Con
 * menos de tres días no hay ritmo que proyectar —un buen lunes daría un mes
 * imposible— y devuelve null.
 */
export function proyeccionDelMes(
  hastaHoy: number,
  now: Date = new Date(),
): number | null {
  const diasDelMes = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const transcurridos =
    now.getDate() - 1 + (now.getHours() * 60 + now.getMinutes()) / 1440;
  if (transcurridos < 3) return null;
  return Math.round((hastaHoy / transcurridos) * diasDelMes);
}

// ── Ranking de productos ──────────────────────────────────────

export type ProductSales = {
  slug: string;
  name: string;
  units: number;
  revenue: number;
};

/** Ranking por unidades vendidas, solo sobre órdenes cobradas. */
export function topProducts(orders: Order[]): ProductSales[] {
  const map = new Map<string, ProductSales>();

  for (const order of orders.filter(isPaid)) {
    for (const item of order.items) {
      const current = map.get(item.slug) ?? {
        slug: item.slug,
        name: item.name,
        units: 0,
        revenue: 0,
      };
      current.units += item.qty;
      current.revenue += item.price * item.qty;
      map.set(item.slug, current);
    }
  }

  return [...map.values()].sort((a, b) => b.units - a.units);
}

// ── Clientes ──────────────────────────────────────────────────

/** No hay tabla de clientes: se arma agrupando las órdenes por email. */
export function customersFromOrders(orders: Order[]): Customer[] {
  const map = new Map<string, Customer>();

  // De más vieja a más nueva, así first/last quedan bien sin comparar fechas
  const cronologicas = [...orders].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
  );

  for (const order of cronologicas) {
    const email = order.customerEmail.trim().toLowerCase();
    const current = map.get(email);
    const pagada = isPaid(order);

    if (!current) {
      map.set(email, {
        email,
        nombre: order.customerName,
        telefono: order.customerPhone,
        ciudad: order.shippingAddress?.ciudad ?? "",
        provincia: order.shippingAddress?.provincia ?? "",
        ordersCount: 1,
        paidCount: pagada ? 1 : 0,
        totalSpent: pagada ? orderRevenue(order) : 0,
        firstOrderAt: order.createdAt,
        lastOrderAt: order.createdAt,
        lastPaidOrderAt: pagada ? order.createdAt : null,
      });
      continue;
    }

    current.ordersCount += 1;
    if (pagada) {
      current.paidCount += 1;
      current.totalSpent += orderRevenue(order);
      current.lastPaidOrderAt = order.createdAt;
    }
    current.lastOrderAt = order.createdAt;
    // Los datos de contacto más recientes son los que valen
    current.nombre = order.customerName;
    current.telefono = order.customerPhone ?? current.telefono;
    current.ciudad = order.shippingAddress?.ciudad ?? current.ciudad;
    current.provincia = order.shippingAddress?.provincia ?? current.provincia;
  }

  return [...map.values()].sort((a, b) => b.totalSpent - a.totalSpent);
}

/** A partir de acá el cliente cuenta como dormido y entra en la lista de
 *  WhatsApp del mes. Dos meses es el corte: menos que eso todavía es alguien
 *  que compró recién. */
export const DIAS_DORMIDO = 60;
/** Entre este corte y el anterior, el cliente se está enfriando. */
export const DIAS_TIBIO = 30;

export type CustomerTemp = "sin-compra" | "reciente" | "tibio" | "dormido";

/** Hace cuánto no compra, y qué tan lejos quedó. `dias` es null cuando nunca
 *  pagó una orden: no es lo mismo que hace mucho que no compra. */
export function customerLapse(
  customer: Customer,
  now: number = Date.now(),
): { dias: number | null; temp: CustomerTemp } {
  if (!customer.lastPaidOrderAt) return { dias: null, temp: "sin-compra" };
  const dias = daysSince(customer.lastPaidOrderAt, now);
  if (dias >= DIAS_DORMIDO) return { dias, temp: "dormido" };
  if (dias >= DIAS_TIBIO) return { dias, temp: "tibio" };
  return { dias, temp: "reciente" };
}

// ── Stock ─────────────────────────────────────────────────────

/** Misma forma que `cartKey` en useCart: así el stock reservado de una
 *  orden (que guarda `slug` + `variant_id`) se cruza con la línea correcta. */
export function stockLineKey(slug: string, variantId?: string | null): string {
  return `${slug}::${variantId ?? ""}`;
}

/** Una fila de stock: el producto entero si no tiene variantes, o una fila
 *  por cada variante — así el panel controla y muestra el stock al nivel
 *  en el que realmente se vende. */
export type StockLine = {
  key: string;
  productId: number;
  productSlug: string;
  productName: string;
  category: string;
  sku: string | null;
  /** El toggle "a la venta" es del producto entero, no de la variante. */
  productInStock: boolean;
  variantId: string | null;
  variantLabel: string | null;
  stock: number | null;
};

export function stockLines(products: AdminProduct[]): StockLine[] {
  const lines: StockLine[] = [];
  for (const product of products) {
    if (product.variants?.length) {
      for (const variant of product.variants) {
        lines.push({
          key: stockLineKey(product.slug, variant.id),
          productId: product.id,
          productSlug: product.slug,
          productName: product.name,
          category: product.category,
          sku: product.sku,
          productInStock: product.inStock,
          variantId: variant.id,
          variantLabel: variant.label,
          stock: variant.stock,
        });
      }
    } else {
      lines.push({
        key: stockLineKey(product.slug),
        productId: product.id,
        productSlug: product.slug,
        productName: product.name,
        category: product.category,
        sku: product.sku,
        productInStock: product.inStock,
        variantId: null,
        variantLabel: null,
        stock: product.stock,
      });
    }
  }
  return lines;
}

/** Unidades producidas en el mes calendario de `now`, por línea de stock
 *  (misma clave que `stockLines`). Solo cuenta `produccion`: un ajuste de
 *  inventario para arriba no es algo que se cosió. */
export function produccionDelMes(
  movimientos: StockMovimiento[],
  now: Date = new Date(),
): Map<string, number> {
  const map = new Map<string, number>();
  const year = now.getFullYear();
  const month = now.getMonth();
  for (const mov of movimientos) {
    if (mov.motivo !== "produccion") continue;
    const fecha = new Date(mov.createdAt);
    if (fecha.getFullYear() !== year || fecha.getMonth() !== month) continue;
    const key = stockLineKey(mov.slug, mov.variantId);
    map.set(key, (map.get(key) ?? 0) + mov.delta);
  }
  return map;
}

// ── Tráfico ───────────────────────────────────────────────────

export type PathCount = { label: string; count: number };

export function topPaths(visits: PageView[], limit = 8): PathCount[] {
  const map = new Map<string, number>();
  for (const visit of visits) {
    map.set(visit.path, (map.get(visit.path) ?? 0) + 1);
  }
  return [...map.entries()]
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, limit);
}

/** Orígenes de las sesiones nuevas. Sin referrer = tráfico directo. */
export function topReferrers(visits: PageView[], limit = 8): PathCount[] {
  const map = new Map<string, number>();

  for (const visit of visits.filter((v) => v.isNewSession)) {
    let label = "Directo";
    if (visit.referrer) {
      try {
        const host = new URL(visit.referrer).hostname.replace(/^www\./, "");
        label = host || "Directo";
      } catch {
        label = visit.referrer;
      }
    }
    map.set(label, (map.get(label) ?? 0) + 1);
  }

  return [...map.entries()]
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, limit);
}

// ── Vistas y conversión por producto ──────────────────────────

/** Con lo que la tienda rutea las fichas. `page_views` no guarda el producto:
 *  guarda el `path`, y el slug es lo que viene después de este prefijo. */
const PRODUCT_PATHS = ["/producto/", "/pliego/"];

/**
 * Slug de la ficha que mira una visita, o null si esa visita no es una ficha.
 *
 * Saca query, hash y la barra final: `/producto/tote-domingo/?utm=ig` y
 * `/producto/tote-domingo` son la misma ficha. Hoy `trackVisit` guarda
 * `location.pathname` pelado, pero alcanza con que alguien llegue de una
 * campaña con `?utm=` para que el mismo producto se parta en dos filas.
 */
export function productSlugFromPath(path: string): string | null {
  const clean = path.split("?")[0].split("#")[0].replace(/\/+$/, "");
  // Las fichas de Pliego van por /pliego/<slug>, con su diseño.
  const prefijo = PRODUCT_PATHS.find((p) => clean.startsWith(p));
  if (!prefijo) return null;
  return clean.slice(prefijo.length) || null;
}

/** Debajo de estas vistas no hay con qué opinar: cinco visitas sin compra
 *  puede ser un día flojo, no un problema del producto. */
export const MIN_VISTAS_SENAL = 10;

/** Lo que la tabla marca en pantalla. */
export type ProductSignal = "mirado-sin-vender" | "convierte-poco";

export type ProductFunnelRow = {
  slug: string;
  name: string;
  /** false cuando el slug aparece en visitas o ventas pero ya no está en el
   *  catálogo: una ficha vieja, renombrada o borrada. */
  inCatalog: boolean;
  /** Vistas de la ficha en el período. No son sesiones: la visita repetida
   *  de la misma persona cuenta cada vez. */
  views: number;
  /** Sesiones distintas que abrieron la ficha */
  sessions: number;
  /** Unidades vendidas en órdenes cobradas */
  units: number;
  /** Órdenes cobradas que incluyeron el producto. Una orden cuenta una sola
   *  vez aunque lleve dos variantes del mismo producto. */
  orders: number;
  /** órdenes ÷ vistas, en % */
  conversion: number;
  signal: ProductSignal | null;
};

export type ProductFunnel = {
  rows: ProductFunnelRow[];
  /** Totales de ficha del período, para la línea de resumen */
  views: number;
  units: number;
  orders: number;
  /** El promedio contra el que se compara cada fila: órdenes de ficha ÷
   *  vistas de ficha del período, en %. */
  conversion: number;
};

type FunnelAcc = Omit<ProductFunnelRow, "conversion" | "signal" | "sessions"> & {
  sessionIds: Set<string>;
};

/**
 * Cruza las visitas a fichas con las ventas cobradas para contestar la
 * pregunta de la semana del lanzamiento: qué producto se mira mucho y se
 * vende poco.
 *
 * Tres límites que la pantalla tiene que decir en voz alta:
 *
 * - La conversión es **órdenes ÷ vistas**, no sobre sesiones: la misma persona
 *   que vuelve tres veces a la ficha cuenta tres veces en el denominador. Es
 *   la cuenta más dura de las dos.
 * - Quien compra sin pasar por la ficha —carrito guardado, link directo al
 *   checkout— suma orden sin sumar vista, así que un producto puede dar más
 *   de 100%.
 * - Si en el período no se vendió nada, ninguna fila se marca: con cero ventas
 *   en toda la tienda, "se mira y no se vende" no dice nada del producto.
 */
export function productFunnel(
  products: AdminProduct[],
  orders: Order[],
  visits: PageView[],
): ProductFunnel {
  const acc = new Map<string, FunnelAcc>();

  const ensure = (
    slug: string,
    name: string | null,
    fromCatalog: boolean,
  ): FunnelAcc => {
    const current = acc.get(slug);
    if (current) {
      // El nombre del catálogo gana siempre; el de la orden solo rellena
      // mientras el producto no esté en el catálogo.
      if (fromCatalog) {
        current.name = name ?? current.name;
        current.inCatalog = true;
      } else if (!current.inCatalog && name) {
        current.name = name;
      }
      return current;
    }
    const created: FunnelAcc = {
      slug,
      name: name ?? slug,
      inCatalog: fromCatalog,
      views: 0,
      units: 0,
      orders: 0,
      sessionIds: new Set<string>(),
    };
    acc.set(slug, created);
    return created;
  };

  // El catálogo entero entra aunque no tenga una sola vista: un producto que
  // nadie mira es un dato, no una fila que convenga esconder.
  for (const product of products) ensure(product.slug, product.name, true);

  for (const visit of visits) {
    const slug = productSlugFromPath(visit.path);
    if (!slug) continue;
    const row = ensure(slug, null, false);
    row.views += 1;
    row.sessionIds.add(visit.sessionId);
  }

  for (const order of orders.filter(isPaid)) {
    const enLaOrden = new Set<string>();
    for (const item of order.items) {
      const row = ensure(item.slug, item.name, false);
      row.units += item.qty;
      enLaOrden.add(item.slug);
    }
    for (const slug of enLaOrden) acc.get(slug)!.orders += 1;
  }

  const totals = { views: 0, units: 0, orders: 0 };
  for (const row of acc.values()) {
    totals.views += row.views;
    totals.units += row.units;
    totals.orders += row.orders;
  }
  const promedio = totals.views ? (totals.orders / totals.views) * 100 : 0;

  const rows: ProductFunnelRow[] = [...acc.values()].map((row) => {
    const conversion = row.views ? (row.orders / row.views) * 100 : 0;

    let signal: ProductSignal | null = null;
    if (row.views >= MIN_VISTAS_SENAL && totals.orders > 0) {
      if (row.orders === 0) signal = "mirado-sin-vender";
      // La mitad del promedio: no marcamos cualquier diferencia, solo la que
      // se nota. Con el promedio en 2%, salta lo que está abajo de 1%.
      else if (conversion < promedio / 2) signal = "convierte-poco";
    }

    return {
      slug: row.slug,
      name: row.name,
      inCatalog: row.inCatalog,
      views: row.views,
      sessions: row.sessionIds.size,
      units: row.units,
      orders: row.orders,
      conversion,
      signal,
    };
  });

  // Orden por defecto: primero lo marcado y, dentro de cada grupo, lo más
  // visto. Los dos rótulos pesan igual — entre una ficha muy mirada que
  // convierte al 1% y una poco mirada que no vendió nunca, la primera es la
  // que mueve el número. Las columnas siguen siendo ordenables a mano.
  rows.sort((a, b) => {
    const marcadas = Number(b.signal !== null) - Number(a.signal !== null);
    if (marcadas) return marcadas;
    if (b.views !== a.views) return b.views - a.views;
    return a.name.localeCompare(b.name, "es-AR");
  });

  return { rows, ...totals, conversion: promedio };
}


// ── De dónde vienen y qué hacen (desde el 30/10/2026) ─────────

/** Una sesión con todo lo que se sabe de ella: de dónde vino, desde qué
 *  aparato, qué miró y hasta dónde llegó. Es la base de los cuadros nuevos de
 *  /admin/estadisticas. */
export type SesionResumida = {
  id: string;
  inicio: string;
  fuente: string;
  canal: string | null;
  campana: string | null;
  device: string | null;
  paginas: number;
  agrego: boolean;
  checkout: boolean;
  pidio: boolean;
  escribio: boolean;
};

export function resumirSesiones(
  visits: PageView[],
  events: StoreEvent[],
): SesionResumida[] {
  const porSesion = new Map<string, PageView[]>();
  for (const visit of visits) {
    const lista = porSesion.get(visit.sessionId) ?? [];
    lista.push(visit);
    porSesion.set(visit.sessionId, lista);
  }
  const conEvento = (kind: StoreEvent["kind"]) =>
    new Set(events.filter((e) => e.kind === kind).map((e) => e.sessionId));
  const agregaron = conEvento("add_to_cart");
  const checkouts = conEvento("begin_checkout");
  const pedidos = conEvento("order_created");
  const escribieron = conEvento("contact_click");

  const sesiones: SesionResumida[] = [];
  for (const [id, lista] of porSesion) {
    lista.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    // La vista que abre la sesión es la que trae las pistas de origen. Si se
    // perdió (rango cortado a mitad de una sesión), vale la primera que hay.
    const primera = lista.find((v) => v.isNewSession) ?? lista[0];
    const { fuente, canal } = clasificarOrigen(primera);
    sesiones.push({
      id,
      inicio: primera.createdAt,
      fuente,
      canal,
      campana: primera.utmCampaign,
      device: primera.device,
      paginas: lista.length,
      agrego: agregaron.has(id),
      checkout: checkouts.has(id),
      pidio: pedidos.has(id),
      escribio: escribieron.has(id),
    });
  }
  return sesiones;
}

export type FilaDeOrigen = {
  label: string;
  sesiones: number;
  /** % de esas sesiones que agregó algo al carrito */
  agregaron: number;
  /** % que empezó el checkout */
  checkout: number;
  /** Cuántas confirmaron un pedido (desde el 30/10) */
  pedidos: number;
  /** % que tocó WhatsApp o Instagram */
  escribieron: number;
  /** Más de una página vista, en % */
  siguieron: number;
};

function agrupar(
  sesiones: SesionResumida[],
  clave: (s: SesionResumida) => string | null,
): FilaDeOrigen[] {
  const grupos = new Map<string, SesionResumida[]>();
  for (const sesion of sesiones) {
    const label = clave(sesion);
    if (!label) continue;
    const lista = grupos.get(label) ?? [];
    lista.push(sesion);
    grupos.set(label, lista);
  }
  const pct = (n: number, total: number) => (total ? (n / total) * 100 : 0);
  return [...grupos.entries()]
    .map(([label, lista]) => ({
      label,
      sesiones: lista.length,
      agregaron: pct(lista.filter((s) => s.agrego).length, lista.length),
      checkout: pct(lista.filter((s) => s.checkout).length, lista.length),
      pedidos: lista.filter((s) => s.pidio).length,
      escribieron: pct(lista.filter((s) => s.escribio).length, lista.length),
      siguieron: pct(lista.filter((s) => s.paginas > 1).length, lista.length),
    }))
    .sort((a, b) => b.sesiones - a.sesiones);
}

/** Por fuente: Instagram, WhatsApp, Google, Sin dato… con la etiqueta del
 *  link como segunda parte cuando la hay ("Instagram · bio"). */
export function porOrigen(sesiones: SesionResumida[]): FilaDeOrigen[] {
  return agrupar(sesiones, (s) =>
    s.canal ? `${s.fuente} · ${s.canal}` : s.fuente,
  );
}

/** Por campaña (utm_campaign). Solo las sesiones que llegaron con una. */
export function porCampana(sesiones: SesionResumida[]): FilaDeOrigen[] {
  return agrupar(sesiones, (s) => s.campana);
}

/** Celular, compu o tablet. Las sesiones de antes del 30/10 no lo tienen y
 *  quedan afuera. */
export function porDevice(sesiones: SesionResumida[]): FilaDeOrigen[] {
  return agrupar(sesiones, (s) =>
    s.device ? (DEVICE_LABEL[s.device] ?? s.device) : null,
  );
}

/** Desde cuándo hay datos de un tipo de evento en lo que se cargó. Sirve
 *  para no comparar contra visitas de antes de que se midiera. */
export function primerEvento(
  events: StoreEvent[],
  kind: StoreEvent["kind"],
): string | null {
  let min: string | null = null;
  for (const e of events) {
    if (e.kind === kind && (!min || e.createdAt < min)) min = e.createdAt;
  }
  return min;
}

export type Profundidad = {
  label: string;
  /** Sesiones que abrieron esa página desde que se mide el scroll */
  sesiones: number;
  /** % de esas sesiones que llegó a cada marca */
  marcas: { pct: 25 | 50 | 75 | 100; alcanzo: number }[];
};

/**
 * Hasta dónde se baja en una página (o en un grupo, como todas las fichas).
 *
 * El denominador son las sesiones que abrieron la página desde el primer
 * evento de scroll: las de antes no pudieron mandar ninguno y bajarían todos
 * los porcentajes.
 */
export function profundidad(
  label: string,
  coincide: (path: string) => boolean,
  visits: PageView[],
  events: StoreEvent[],
): Profundidad | null {
  const desde = primerEvento(events, "scroll");
  if (!desde) return null;
  const vieron = new Set(
    visits
      .filter((v) => v.createdAt >= desde && coincide(v.path))
      .map((v) => v.sessionId),
  );
  if (vieron.size === 0) return null;

  const maxPorSesion = new Map<string, number>();
  for (const e of events) {
    if (e.kind !== "scroll" || !e.path || !coincide(e.path)) continue;
    if (!vieron.has(e.sessionId)) continue;
    maxPorSesion.set(
      e.sessionId,
      Math.max(maxPorSesion.get(e.sessionId) ?? 0, e.qty ?? 0),
    );
  }

  const marcas = ([25, 50, 75, 100] as const).map((pct) => ({
    pct,
    alcanzo:
      ([...maxPorSesion.values()].filter((m) => m >= pct).length /
        vieron.size) *
      100,
  }));
  return { label, sesiones: vieron.size, marcas };
}

/** Clicks a WhatsApp e Instagram, por canal y por página donde pasaron. */
export function contactosPorPagina(events: StoreEvent[]): PathCount[] {
  const map = new Map<string, Set<string>>();
  for (const e of events) {
    if (e.kind !== "contact_click") continue;
    const canal = e.detail === "instagram" ? "Instagram" : "WhatsApp";
    const label = `${canal} · ${etiquetaDePagina(e.path ?? "")}`;
    const set = map.get(label) ?? new Set<string>();
    set.add(e.sessionId);
    map.set(label, set);
  }
  return [...map.entries()]
    .map(([label, set]) => ({ label, count: set.size }))
    .sort((a, b) => b.count - a.count);
}

/** Filtros y órdenes usados en /tienda, en sesiones. */
export function filtrosUsados(events: StoreEvent[]): PathCount[] {
  const NOMBRES: Record<string, string> = {
    "categoria:all": "Categoría: todo",
    "categoria:almohadones": "Categoría: almohadones",
    "categoria:individuales": "Categoría: individuales",
    "categoria:manteles": "Categoría: manteles",
    "categoria:lamparas": "Categoría: lámparas",
    "orden:destacados": "Orden: destacados",
    "orden:novedades": "Orden: novedades",
    "orden:precio-asc": "Orden: precio de menor a mayor",
    "orden:precio-desc": "Orden: precio de mayor a menor",
  };
  const map = new Map<string, Set<string>>();
  for (const e of events) {
    if (e.kind !== "filter" || !e.detail) continue;
    const label = NOMBRES[e.detail] ?? e.detail;
    const set = map.get(label) ?? new Set<string>();
    set.add(e.sessionId);
    map.set(label, set);
  }
  return [...map.entries()]
    .map(([label, set]) => ({ label, count: set.size }))
    .sort((a, b) => b.count - a.count);
}

/** Por qué no entró el pedido, en veces. */
export function erroresDeCheckout(events: StoreEvent[]): PathCount[] {
  const map = new Map<string, number>();
  for (const e of events) {
    if (e.kind !== "checkout_error") continue;
    const label = e.detail ?? "Sin detalle";
    map.set(label, (map.get(label) ?? 0) + 1);
  }
  return [...map.entries()]
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count);
}

/** Cómo se lee un path en el panel. */
export function etiquetaDePagina(path: string): string {
  const clean = path.split("?")[0].replace(/\/+$/, "") || "/";
  if (clean === "/") return "home";
  if (clean.startsWith("/producto/")) return `ficha ${clean.slice(10)}`;
  return clean.slice(1);
}
