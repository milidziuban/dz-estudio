import { formatPrice } from "./format";

/** Lo que la tienda sabe del envío a todo el país, tal como lo arma
 *  `useEnvioNacional`. Mientras `listo` sea false —la configuración está
 *  cargando o no se pudo leer— los textos solo dicen que se envía a todo el
 *  país, sin costo ni forma de pago: nada que después haya que corregir. Que
 *  el costo se coordina por WhatsApp se dice únicamente cuando la
 *  configuración llegó y la opción está apagada (`activo` en false). */
export type EnvioNacional = {
  listo: boolean;
  activo: boolean;
  costo: number;
  rebajaDesde: number | null;
  costoRebajado: number;
};

const COORDINAR = "el costo se coordina por WhatsApp";

/** "a $7.500 desde $50.000" ("gratis desde…" si baja a cero), o null si no hay
 *  rebaja. */
const rebaja = ({ rebajaDesde, costoRebajado }: EnvioNacional): string | null => {
  if (rebajaDesde === null) return null;
  const cuanto = costoRebajado > 0 ? `a ${formatPrice(costoRebajado)}` : "gratis";
  return `${cuanto} desde ${formatPrice(rebajaDesde)}`;
};

/** "$15.000", o "sin cargo" si el panel lo dejó en cero. */
const costo = ({ costo }: EnvioNacional): string =>
  costo > 0 ? formatPrice(costo) : "sin cargo";

const mayuscula = (texto: string): string =>
  texto.charAt(0).toUpperCase() + texto.slice(1);

/** Oración completa, para la ficha de producto. */
export function envioFrase(envio: EnvioNacional): string {
  if (!envio.listo) return "Envíos a todo el país.";
  if (!envio.activo) {
    return "Envíos a todo el país. El costo del envío lo coordinamos por WhatsApp antes de despachar.";
  }
  if (envio.costo <= 0) return "Envío sin cargo a todo el país.";
  const desde = rebaja(envio);
  return `Envío a todo el país a ${costo(envio)}, vaya a donde vaya.${
    desde ? ` ${mayuscula(desde)}.` : ""
  }`;
}

/** Una línea corta, para el footer. */
export function envioFraseCorta(envio: EnvioNacional): string {
  if (!envio.listo) return "Envíos a todo el país";
  if (!envio.activo) return `Envíos a todo el país, ${COORDINAR}`;
  if (envio.costo <= 0) return "Envío sin cargo a todo el país";
  const desde = rebaja(envio);
  return `Envío a todo el país a ${costo(envio)}${desde ? `, ${desde}` : ""}`;
}

/** Etiqueta mono del hero: lo más fuerte que haya para decir. */
export function envioTitular(envio: EnvioNacional): string {
  if (!envio.activo) return "Envíos a todo el país";
  if (envio.costo <= 0) return "Envío sin cargo a todo el país";
  const desde = rebaja(envio);
  return desde ? `Envío ${desde}` : `Envío a todo el país a ${costo(envio)}`;
}

/** Bajada del bloque de valores de la home, debajo de "Envíos a todo el país". */
export function envioDetalle(envio: EnvioNacional): string {
  if (!envio.listo) return "Vaya a donde vaya.";
  if (!envio.activo) {
    return "El costo lo coordinamos por WhatsApp antes de despachar.";
  }
  if (envio.costo <= 0) return "Sin cargo, vaya a donde vaya.";
  const desde = rebaja(envio);
  return `${formatPrice(envio.costo)} fijos, vaya a donde vaya.${
    desde ? ` ${mayuscula(desde)}.` : ""
  }`;
}
