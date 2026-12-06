import { useEffect } from "react";
import { useCart } from "../hooks/useCart";
import { useEnvioNacional } from "../hooks/useEnvioNacional";
import { useInstallments } from "../hooks/useInstallments";
import { useProducts } from "../hooks/useProducts";
import { cartSubtotal, resolveCartItems } from "../lib/cart";
import { cn } from "../lib/cn";
import { formatPrice } from "../lib/format";
import {
  bestDiscount,
  comboFaltan,
  DEFAULT_PROMOS,
  esComboArmado,
} from "../lib/promos";
import {
  SETTINGS_DEFAULTS,
  useStoreSettings,
} from "../hooks/useStoreSettings";
import { cartWhatsappUrl } from "../lib/whatsapp";
import Button from "./Button";
import CartItemRow from "./CartItemRow";

export default function CartDrawer() {
  const isOpen = useCart((s) => s.isOpen);
  const close = useCart((s) => s.close);
  const items = useCart((s) => s.items);
  const limitar = useCart((s) => s.limitar);
  const { data: products = [], isLoading } = useProducts();
  const { data: settings } = useStoreSettings();
  const promos = settings?.marketing.promos ?? DEFAULT_PROMOS;
  const cuotas = useInstallments();

  const resolved = resolveCartItems(items, products);
  const subtotal = cartSubtotal(resolved);
  const count = resolved.reduce((total, item) => total + item.qty, 0);
  // En el drawer todavía no se eligió el medio de pago: mostramos solo las
  // promos que ya están ganadas.
  const discount = bestDiscount(resolved, subtotal, false, promos);
  const faltan = comboFaltan(resolved, promos);
  const total = subtotal - (discount?.amount ?? 0);

  // Mientras el envío se coordine por WhatsApp, el carrito no puede prometer
  // que el costo "se calcula al final": no se calcula en la tienda. Se mira
  // la configuración y no un cartel fijo, para que el día que se prendan las
  // transportistas el texto vuelva solo.
  const envios = settings?.envios ?? SETTINGS_DEFAULTS.envios;
  const cotizaEnLaTienda = envios.options.some(
    (option) => option.enabled && option.mode !== "a-coordinar" && option.cost > 0,
  );
  // La rebaja del envío se mide sobre el subtotal antes de descuentos, igual
  // que en recalculate_order_totals: si no, el carrito diría un precio y la
  // base cobraría otro.
  const rebajaDesde = cotizaEnLaTienda ? envios.freeShippingFrom : null;
  const llegaALaRebaja = rebajaDesde !== null && subtotal >= rebajaDesde;
  const envioGratis = llegaALaRebaja && envios.costoRebajado === 0;
  const faltaParaRebaja =
    rebajaDesde !== null && !llegaALaRebaja ? rebajaDesde - subtotal : null;

  // El envío a todo el país tiene precio fijo, así que el carrito ya lo sabe:
  // decir "se calcula al final" al lado de un aviso de rebaja no cerraba.
  // `null` mientras la opción esté apagada o la configuración no haya llegado.
  const nacional = useEnvioNacional();
  const costoEnvio = !nacional.activo
    ? null
    : llegaALaRebaja
      ? Math.min(nacional.costo, envios.costoRebajado)
      : nacional.costo;
  const ahorroEnvio = nacional.costo - envios.costoRebajado;
  const muestraRebaja =
    faltaParaRebaja !== null && (envios.costoRebajado === 0 || ahorroEnvio > 0);

  // El drawer está montado en todas las páginas de la tienda, así que es el
  // lugar donde el carrito guardado se pone al día con el stock de hoy: sin
  // esto el número del header seguiría contando unidades que ya no existen.
  useEffect(() => {
    if (isLoading || products.length === 0) return;
    limitar(Object.fromEntries(resolved.map((item) => [item.key, item.max])));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [products, items, isLoading, limitar]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [isOpen, close]);

  return (
    <div
      className={cn("fixed inset-0 z-50", !isOpen && "pointer-events-none")}
      aria-hidden={!isOpen}
    >
      <button
        type="button"
        aria-label="Cerrar carrito"
        tabIndex={isOpen ? 0 : -1}
        onClick={close}
        className={cn(
          "absolute inset-0 bg-ink/50 transition-opacity duration-300",
          isOpen ? "opacity-100" : "opacity-0",
        )}
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="Carrito"
        className={cn(
          "absolute inset-y-0 right-0 flex w-[420px] max-w-[92vw] flex-col bg-cream shadow-2xl shadow-ink/20 transition-transform duration-300",
          isOpen ? "translate-x-0" : "translate-x-full",
        )}
      >
        <div className="flex items-center justify-between border-b border-ink/10 px-5 py-4">
          <p className="font-mono text-sm font-medium uppercase tracking-widest">
            ✦ Tu carrito {count > 0 && `(${count})`}
          </p>
          <button
            type="button"
            aria-label="Cerrar carrito"
            onClick={close}
            className="flex h-9 w-9 items-center justify-center rounded-full text-lg transition-colors hover:bg-ink/5"
          >
            ✕
          </button>
        </div>

        {isLoading && items.length > 0 ? (
          <p
            className="flex-1 animate-pulse px-8 py-16 text-center font-mono text-sm uppercase tracking-widest"
            role="status"
          >
            ✦ Cargando…
          </p>
        ) : resolved.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-6 px-8 text-center">
            <p className="font-serif text-2xl italic leading-snug">
              Tu carrito está vacío. Vamos a arreglar eso.
            </p>
            <Button to="/tienda" onClick={close}>
              Ver la tienda ✦
            </Button>
          </div>
        ) : (
          <>
            <ul className="flex-1 overflow-y-auto px-5">
              {resolved.map((item) => (
                <CartItemRow key={item.key} item={item} />
              ))}
            </ul>

            <div className="border-t border-ink/10 p-5">
              {faltan && (
                <p className="mb-4 rounded-xl bg-amarillo px-4 py-3 text-xs leading-relaxed">
                  ✦ Sumá {faltan.faltan} {faltan.noun} más y se te aplica{" "}
                  <strong>{promos.combo.percent}% de descuento</strong>.
                </p>
              )}

              {muestraRebaja && faltaParaRebaja !== null && (
                <p className="mb-4 rounded-xl bg-white px-4 py-3 text-xs leading-relaxed">
                  ✦ Agregando {formatPrice(faltaParaRebaja)} más,{" "}
                  {envios.costoRebajado > 0 ? (
                    <>
                      pagás <strong>{formatPrice(envios.costoRebajado)}</strong>{" "}
                      de envío
                    </>
                  ) : (
                    <>
                      el envío es <strong>gratis</strong>
                    </>
                  )}
                  .
                </p>
              )}

              <dl className="space-y-1.5 font-mono text-sm tracking-wider">
                <div className="flex justify-between">
                  <dt className="uppercase text-xs">Subtotal</dt>
                  <dd>{formatPrice(subtotal)}</dd>
                </div>
                {discount && (
                  <div className="flex justify-between gap-3 text-verde-ink">
                    <dt className="text-xs uppercase">{discount.label}</dt>
                    <dd className="whitespace-nowrap">
                      −{formatPrice(discount.amount)}
                    </dd>
                  </div>
                )}
                <div className="flex justify-between gap-3">
                  <dt className="uppercase text-xs">Envío</dt>
                  <dd className="text-right text-xs">
                    {envioGratis || costoEnvio === 0 ? (
                      "Gratis"
                    ) : costoEnvio !== null ? (
                      <>
                        {formatPrice(costoEnvio)}
                        <span className="block text-[11px] text-ink/65">
                          o retiro gratis
                        </span>
                      </>
                    ) : cotizaEnLaTienda ? (
                      "Se calcula al final"
                    ) : (
                      "A coordinar"
                    )}
                  </dd>
                </div>
                <div className="flex justify-between border-t border-ink/15 pt-2 text-base font-medium">
                  <dt className="uppercase">
                    {costoEnvio !== null && costoEnvio > 0
                      ? "Total sin envío"
                      : "Total"}
                  </dt>
                  <dd>{formatPrice(total)}</dd>
                </div>
              </dl>

              <p className="mt-2 text-xs text-ink/65">
                {cuotas.detail}.
                {resolved.some((i) => !esComboArmado(i.product.slug)) && (
                  <>
                    {" "}
                    Pagando por transferencia,{" "}
                    {promos.transferencia.percent}% off
                    {resolved.some((i) => esComboArmado(i.product.slug))
                      ? " (los combos ya vienen rebajados)"
                      : ""}
                    .
                  </>
                )}
              </p>

              <Button to="/checkout" onClick={close} className="mt-4 w-full">
                Ir al checkout ✦
              </Button>
              <a
                href={cartWhatsappUrl(resolved, subtotal, discount)}
                target="_blank"
                rel="noopener noreferrer"
                onClick={close}
                className="mt-2 flex w-full items-center justify-center rounded-full border border-ink px-8 py-3 font-mono text-xs font-medium uppercase tracking-widest transition-colors hover:bg-ink hover:text-cream"
              >
                O comprar por WhatsApp
              </a>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
