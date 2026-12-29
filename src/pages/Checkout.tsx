import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { useNavigate } from "react-router-dom";
import Button from "../components/Button";
import Card from "../components/Card";
import ProductImage from "../components/ProductImage";
import SelectField from "../components/SelectField";
import Seo from "../components/Seo";
import TextareaField from "../components/TextareaField";
import TextField from "../components/TextField";
import { useCart } from "../hooks/useCart";
import { useInstallments } from "../hooks/useInstallments";
import { useProducts } from "../hooks/useProducts";
import { useShippingQuote } from "../hooks/useShippingQuote";
import {
  stashPurchase,
  trackBeginCheckout,
  trackCheckoutDatos,
  trackCheckoutEnvio,
  trackCheckoutError,
  trackOrderCreated,
} from "../lib/analytics";
import { cartSubtotal, resolveCartItems } from "../lib/cart";
import {
  checkoutSchema,
  esACoordinar,
  faltanDatosBancarios,
  guardarEnvioACoordinar,
  PESO_GRAMOS_DEFAULT,
  PROVINCIAS,
  type CheckoutData,
} from "../lib/checkout";
import { cn } from "../lib/cn";
import {
  cuponDiscount,
  mejorDescuento,
  validarCupon,
  type Cupon,
} from "../lib/cupones";
import { formatPrice } from "../lib/format";
import {
  avisoTransferencia,
  bestDiscount,
  DEFAULT_PROMOS,
} from "../lib/promos";
import {
  SETTINGS_DEFAULTS,
  useStoreSettings,
} from "../hooks/useStoreSettings";
import { SITE } from "../lib/site";
import { supabase } from "../lib/supabase";
import { checkoutWhatsappUrl } from "../lib/whatsapp";

const STEPS = [
  { number: 1, label: "Contacto" },
  { number: 2, label: "Envío" },
  { number: 3, label: "Pago" },
];

// En el orden en que están en pantalla: al validar, el foco va al primero
// que falla, y en el paso 2 el código postal va antes que todo lo demás.
const STEP_FIELDS: Record<number, (keyof CheckoutData)[]> = {
  1: ["email", "telefono", "nombre", "apellido"],
  2: ["cp", "envio", "direccion", "ciudad", "provincia"],
};

/** Qué se le muestra a la clienta cuando el pedido no se puede guardar. */
type ErrorDePedido = { titulo: string; ayuda: string };

const ERROR_GENERICO: ErrorDePedido = {
  titulo: "No pudimos guardar el pedido",
  ayuda:
    "Reintentá en un momento — tus datos siguen acá. Si sigue sin andar, mandanos el detalle por WhatsApp y lo cerramos a mano.",
};

/** El error del insert lo levanta `recalculate_order_totals` (ver la migración
 *  20260908150000). Viene con `hint`, que dice de qué se trata, y `details`,
 *  que trae el producto y cuántos quedan en JSON. El texto se escribe acá y no
 *  parseando el mensaje de Postgres, que está redactado para los logs. */
function errorDePedido(error: {
  hint?: string | null;
  details?: string | null;
}): ErrorDePedido {
  // El cupón se validó al aplicarlo, pero la base vuelve a mirarlo al guardar:
  // pudo vencerse o agotarse mientras la clienta cargaba los datos
  // (migración 20260912201842).
  if (error.hint === "cupon-invalido") {
    return {
      titulo: "El cupón ya no está vigente",
      ayuda:
        "Quitalo del resumen y confirmá de nuevo — el resto del pedido sigue igual. Si creés que tendría que andar, escribinos.",
    };
  }

  if (error.hint === "cupon-minimo") {
    try {
      const { minimo } = JSON.parse(error.details ?? "") as { minimo: number };
      return {
        titulo: "El cupón no llega al mínimo",
        ayuda: `Vale para compras desde ${formatPrice(minimo)}. Quitalo del resumen para seguir, o sumá algo más al carrito.`,
      };
    } catch {
      return ERROR_GENERICO;
    }
  }

  if (error.hint === "fuera-de-venta") {
    return {
      titulo: "Uno de los productos del carrito ya no está a la venta",
      ayuda:
        "Sacalo del carrito y seguí con el resto. Si lo querés igual, escribinos y lo vemos.",
    };
  }

  if (error.hint === "sin-stock") {
    // Si el JSON viniera raro, mejor el texto genérico que un pedido roto.
    try {
      const { nombre, quedan } = JSON.parse(error.details ?? "") as {
        nombre: string;
        quedan: number;
      };
      return {
        titulo:
          quedan === 0
            ? `Nos quedamos sin ${nombre}`
            : `${quedan === 1 ? "Queda" : "Quedan"} ${quedan} de ${nombre}`,
        ayuda:
          quedan === 0
            ? "Sacalo del carrito y seguí con el resto. Si lo querés igual, escribinos y vemos cuándo podemos tenerlo."
            : "Ajustá la cantidad en el carrito y seguí con la compra. Si querés más, escribinos y lo vemos.",
      };
    } catch {
      return ERROR_GENERICO;
    }
  }

  return ERROR_GENERICO;
}

export default function Checkout() {
  const items = useCart((s) => s.items);
  const clearCart = useCart((s) => s.clear);
  const { data: products = [], isLoading } = useProducts();
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [submitError, setSubmitError] = useState<ErrorDePedido | null>(null);

  // Cupón: el campo arranca plegado —la mayoría no tiene uno— y lo que se
  // aplicó queda acá hasta que la clienta lo saque. El monto se recalcula
  // con el resto del resumen; la base lo vuelve a validar al guardar.
  const [cuponAbierto, setCuponAbierto] = useState(false);
  const [codigoCupon, setCodigoCupon] = useState("");
  const [cupon, setCupon] = useState<Cupon | null>(null);
  const [cuponError, setCuponError] = useState<string | null>(null);
  const [validandoCupon, setValidandoCupon] = useState(false);

  const {
    register,
    handleSubmit,
    trigger,
    watch,
    getValues,
    getFieldState,
    setValue,
    resetField,
    formState: { errors, isSubmitting },
  } = useForm<CheckoutData>({
    resolver: zodResolver(checkoutSchema),
    defaultValues: { pago: "mp", provincia: "" },
    mode: "onTouched",
  });

  // Un error marcado al tocar Continuar se borra apenas el dato queda bien, no
  // recién al salir del campo: si no, el mensaje desaparecía mientras se hacía
  // click en Continuar, el botón se corría y el click se perdía.
  useEffect(() => {
    const { unsubscribe } = watch((_, { name }) => {
      if (name && getFieldState(name).error) void trigger(name);
    });
    return unsubscribe;
  }, [watch, getFieldState, trigger]);

  // Costos de envío, datos bancarios y promos salen de store_settings, que se
  // edita en /admin. Mientras la query carga no se muestra el checkout: los
  // del código son el respaldo por si la lectura falla, y mostrarlos un
  // instante era mostrar un envío que después cambiaba.
  const { data: settings, isLoading: cargandoConfig } = useStoreSettings();
  const envios = settings?.envios ?? SETTINGS_DEFAULTS.envios;
  const banco = (settings?.pagos ?? SETTINGS_DEFAULTS.pagos).transferencia;
  const promos = settings?.marketing.promos ?? DEFAULT_PROMOS;
  const cuotas = useInstallments();
  const shippingOptions = envios.options.filter((option) => option.enabled);
  // El retiro no es una opción más de la lista: es el atajo de arriba, el que
  // saltea código postal, transportistas y dirección de un solo clic.
  const opcionRetiro = shippingOptions.find((option) => option.id === "retiro");
  const opcionesDeEnvio = shippingOptions.filter(
    (option) => option.id !== "retiro",
  );
  const distribucion = settings?.distribucion ?? SETTINGS_DEFAULTS.distribucion;
  const puntoRetiro = distribucion.locations.find((location) => location.retiro);

  const resolved = resolveCartItems(items, products);
  const subtotal = cartSubtotal(resolved);
  const envioSel = watch("envio");
  // Quien retira no carga dirección: los campos se ocultan y el esquema deja
  // de exigirlos (ver `checkoutSchema`).
  const esRetiro = envioSel === "retiro";
  const pagoSel = watch("pago");
  const cpWatched = watch("cp") ?? "";
  const cpCompleto = cpWatched.trim().length >= 4;

  /** Lo que había elegido antes de tocar "Lo retiro": si se arrepiente y
   *  vuelve al envío, encuentra la transportista donde la dejó. El código
   *  postal no hace falta guardarlo: el campo se desmonta pero el formulario
   *  se lo acuerda igual. */
  const envioAntesDeRetiro = useRef<CheckoutData["envio"] | null>(null);
  const elegirRetiro = () => {
    envioAntesDeRetiro.current = esRetiro ? null : (envioSel ?? null);
    setValue("envio", "retiro", { shouldValidate: true, shouldDirty: true });
  };
  const volverAlEnvio = () => {
    const previo = envioAntesDeRetiro.current;
    if (previo) setValue("envio", previo, { shouldValidate: true });
    else resetField("envio");
  };

  // Con una sola forma de envío —con las transportistas apagadas y sin el
  // envío a coordinar de Santa Fe Capital— no hay nada que elegir: queda
  // marcada y la clienta no se come un "Elegí cómo lo recibís" por una lista
  // de una.
  const unicaFormaDeEnvio =
    opcionesDeEnvio.length === 1 ? opcionesDeEnvio[0].id : null;
  useEffect(() => {
    if (step === 2 && !envioSel && unicaFormaDeEnvio) {
      setValue("envio", unicaFormaDeEnvio as CheckoutData["envio"]);
    }
  }, [step, envioSel, unicaFormaDeEnvio, setValue]);

  // Peso real del carrito, para cotizar con la transportista.
  const cartWeightGrams = resolved.reduce(
    (total, { product, qty }) =>
      total + (product.pesoGramos ?? PESO_GRAMOS_DEFAULT) * qty,
    0,
  );
  const hasLiveOptions = shippingOptions.some((o) => o.mode === "vivo");
  const quote = useShippingQuote(
    hasLiveOptions ? cpWatched : "",
    cartWeightGrams,
  );
  const correo = quote.data?.correoArgentino;

  /** Costo en vivo si ya lo cotizamos; null si todavía no hay respuesta útil. */
  const liveCostFor = (option: (typeof shippingOptions)[number]) => {
    if (option.mode !== "vivo" || option.provider !== "correo-argentino") {
      return null;
    }
    if (!correo?.configured) return null;
    return option.service === "sucursal" ? correo.sucursal : correo.domicilio;
  };

  const isQuoting = (option: (typeof shippingOptions)[number]) =>
    option.mode === "vivo" && cpCompleto && (quote.isLoading || quote.isFetching);

  // El envío baja a `costoRebajado` a partir del monto configurado (null = sin
  // rebaja; 0 = gratis).
  const llegaALaRebaja =
    envios.freeShippingFrom !== null && subtotal >= envios.freeShippingFrom;
  // El cupón de envío gratis va sobre la línea de envío, no sobre los
  // productos: con él, hasta el envío a coordinar es sin cargo.
  const envioGratisPorCupon = cupon?.kind === "free-shipping";
  // Cuánto falta para la rebaja. Solo tiene sentido si hay alguna opción que
  // se cobre: con retiro y "a coordinar" no hay nada que ahorrar.
  const cobraAlgunEnvio = opcionesDeEnvio.some(
    (option) => !esACoordinar(option) && option.cost > 0,
  );
  const faltaParaRebaja =
    cobraAlgunEnvio &&
    !envioGratisPorCupon &&
    envios.freeShippingFrom !== null &&
    !llegaALaRebaja
      ? envios.freeShippingFrom - subtotal
      : null;
  // Cuánto menos se paga de envío al llegar a la rebaja: se mide contra el
  // envío más caro que se cobre, que es el que la clienta vería.
  const ahorroEnvio =
    Math.max(
      0,
      ...opcionesDeEnvio
        .filter((option) => !esACoordinar(option))
        .map((option) => option.cost),
    ) - envios.costoRebajado;

  /** Cuánto sale el envío. `null` = a coordinar: todavía no lo sabemos, no
   *  se muestra ningún número y no entra en el total. */
  const costFor = (option: (typeof shippingOptions)[number]): number | null =>
    envioGratisPorCupon
      ? 0
      : esACoordinar(option)
        ? null
        : llegaALaRebaja
          ? Math.min(liveCostFor(option) ?? option.cost, envios.costoRebajado)
          : (liveCostFor(option) ?? option.cost);

  /** Lo que va a la derecha de cada opción. Nunca "$0" ni "Gratis" para el
   *  envío a coordinar: eso se lee como envío gratis y no lo es. Las que
   *  cotizan en vivo no muestran número hasta tener el código postal: el de
   *  respaldo del panel se usa solo si la cotización falla. */
  const priceLabel = (option: (typeof shippingOptions)[number]): string => {
    if (option.mode === "vivo" && !cpCompleto && !llegaALaRebaja) {
      return "Según tu CP";
    }
    if (isQuoting(option)) return "Calculando…";
    const costo = costFor(option);
    if (costo === null) return "A coordinar";
    return costo === 0 ? "Gratis" : formatPrice(costo);
  };

  const selectedOption = shippingOptions.find((o) => o.id === envioSel);
  // undefined = todavía no eligió · null = a coordinar
  const shippingCost = selectedOption ? costFor(selectedOption) : undefined;
  const envioACoordinar = shippingCost === null;

  // Las promos de Tienda Nube no se combinan: se aplica la más conveniente.
  // El cupón entra en la misma comparación: tampoco se suma, gana el mayor.
  const descuentoPagando = (porTransferencia: boolean) =>
    mejorDescuento(
      bestDiscount(resolved, subtotal, porTransferencia, promos),
      cupon ? cuponDiscount(cupon, subtotal) : null,
    );
  const { discount, cuponPerdio } = descuentoPagando(
    pagoSel === "transferencia",
  );
  const transferencia = avisoTransferencia(
    resolved,
    descuentoPagando(true).discount,
    descuentoPagando(false).discount,
    promos,
  );
  const total = subtotal - (discount?.amount ?? 0) + (shippingCost ?? 0);

  const aplicarCupon = async () => {
    setValidandoCupon(true);
    setCuponError(null);
    const resultado = await validarCupon(codigoCupon, subtotal);
    setValidandoCupon(false);
    if (resultado.ok) {
      setCupon(resultado.cupon);
      setCodigoCupon("");
    } else {
      setCuponError(resultado.error);
    }
  };

  const quitarCupon = () => {
    setCupon(null);
    setCuponError(null);
    setSubmitError(null);
  };

  // `begin_checkout`, una sola vez por visita. Espera a que el carrito esté
  // resuelto: los productos llegan por query y en el primer render no están.
  const inicioMedido = useRef(false);

  /** El pedido que ya entró en la base, con la huella de lo que se guardó.
   *  Sirve para que un reintento no lo duplique — ver `onSubmit`. */
  const ordenGuardada = useRef<{ id: string; huella: string } | null>(null);
  useEffect(() => {
    if (inicioMedido.current || resolved.length === 0) return;
    inicioMedido.current = true;
    trackBeginCheckout(resolved, subtotal);
  }, [resolved, subtotal]);

  // Cada paso reemplaza al anterior en el mismo lugar de la página: sin esto el
  // scroll queda donde estaba el botón y, en el celular, el paso nuevo arranca
  // fuera de pantalla. Va en un efecto porque el título recién existe cuando el
  // paso ya se dibujó, y así vale para Continuar, Volver y los números. El
  // aire para el encabezado fijo lo pone el `scroll-mt` del fieldset, y si el
  // salto es suave o directo lo decide globals.css.
  const tituloPaso = useRef<HTMLHeadingElement>(null);
  const pasoAnterior = useRef(step);
  useEffect(() => {
    if (pasoAnterior.current === step) return;
    pasoAnterior.current = step;
    const titulo = tituloPaso.current;
    titulo?.focus({ preventScroll: true });
    titulo?.closest("fieldset")?.scrollIntoView({ block: "start" });
  }, [step]);

  if (isLoading || cargandoConfig) {
    return (
      <p
        className="animate-pulse px-5 py-24 text-center font-mono text-sm uppercase tracking-widest"
        role="status"
      >
        ✦ Cargando…
      </p>
    );
  }

  if (resolved.length === 0) {
    return (
      <div className="px-5 py-24 text-center">
        <Seo title="Checkout" path="/checkout" noindex />
        <p className="font-serif text-3xl italic">
          No hay nada para pagar todavía ✧
        </p>
        <p className="mt-3">
          Tu carrito está vacío. Vamos a arreglar eso.
        </p>
        <Button to="/tienda" className="mt-8">
          Ver la tienda ✦
        </Button>
      </div>
    );
  }

  const goToStep = async (target: number) => {
    if (target <= step) {
      setStep(target);
      return;
    }
    const fields = STEP_FIELDS[step];
    if (!(await trigger(fields))) {
      const conError = fields.find((nombre) => getFieldState(nombre).error);
      const campo = document.querySelector<HTMLElement>(
        `form [name="${conError}"]`,
      );
      campo?.focus({ preventScroll: true });
      campo?.scrollIntoView({ block: "center" });
      return;
    }
    // Tocando el 3 desde Contacto no se saltea Envío: si le falta algo, se
    // para ahí. Se mira sin `trigger` para no recibirla con todo en rojo.
    if (step === 1 && target === 3) {
      const revision = checkoutSchema.safeParse(getValues());
      const faltaEnvio = revision.error?.issues.some((issue) =>
        STEP_FIELDS[2].includes(issue.path[0] as keyof CheckoutData),
      );
      if (faltaEnvio) target = 2;
    }
    // Cada paso que se pasa hacia adelante queda medido: es lo que dice dónde
    // se queda la gente que empieza el checkout y no compra.
    if (step === 1 && target >= 2) trackCheckoutDatos(resolved, subtotal);
    if (step <= 2 && target === 3) {
      trackCheckoutEnvio(resolved, subtotal, envioSel ?? "sin-elegir");
    }
    setStep(target);
  };

  const onSubmit = async (data: CheckoutData) => {
    setSubmitError(null);

    const orderItems = resolved.map(({ product, variant, qty }) => ({
      slug: product.slug,
      name: product.name,
      variant: variant?.label ?? null,
      variant_id: variant?.id ?? null,
      price: product.price,
      qty,
    }));

    // id generado en el cliente: la anon key puede insertar órdenes pero no
    // leerlas (RLS), así que no podemos pedir el id de vuelta.
    //
    // Y por lo mismo tampoco puede editarlas: si Mercado Pago no contesta y la
    // clienta toca "Pagar" de nuevo, un id nuevo dejaría dos pedidos pendientes
    // por la misma compra. Así que el id se guarda junto con una huella de lo
    // que se insertó, y el reintento reusa los dos: mismo pedido, mismo id, un
    // solo insert. Si entre un intento y otro cambió algo —el formulario, el
    // carrito, el costo del envío— la huella deja de coincidir y entra un
    // pedido nuevo; el anterior nunca se pagó.
    const huella = JSON.stringify([
      data,
      orderItems,
      total,
      shippingCost,
      cupon?.code ?? null,
    ]);
    const guardada = ordenGuardada.current;
    const orderId =
      guardada?.huella === huella ? guardada.id : crypto.randomUUID();

    if (guardada?.huella !== huella) {
      const { error } = await supabase.from("orders").insert({
        id: orderId,
        customer_email: data.email,
        customer_name: `${data.nombre} ${data.apellido}`,
        customer_phone: data.telefono,
        // La columna es `not null`: en retiro va el objeto vacío, y el panel y
        // los mails muestran el depósito a partir de `shipping_method`.
        shipping_address:
          data.envio === "retiro"
            ? {}
            : {
                direccion: data.direccion,
                ciudad: data.ciudad,
                provincia: data.provincia,
                cp: data.cp,
              },
        shipping_method: data.envio,
        customer_notes: data.notas || null,
        items: orderItems,
        subtotal,
        discount: discount?.amount ?? 0,
        discount_label: discount?.label ?? null,
        shipping_cost: shippingCost ?? 0,
        total,
        payment_method: data.pago,
        status: "pending",
        // Viaja el código, no el descuento: la base lo valida de nuevo y
        // calcula lo que corresponde (o rechaza el pedido con `hint`).
        coupon_code: cupon?.code ?? null,
      });

      if (error) {
        const problema = errorDePedido(error);
        trackCheckoutError(problema.titulo);
        setSubmitError(problema);
        return;
      }

      ordenGuardada.current = { id: orderId, huella };
      trackOrderCreated(resolved, total, data.pago, data.envio);
    }

    // El pedido queda guardado para medir la compra en la pantalla de gracias:
    // volviendo de Mercado Pago el carrito ya está vacío y la URL solo trae el
    // id de la orden. Se manda desde allá, que es donde la compra está cerrada.
    stashPurchase(orderId, resolved, {
      value: total,
      shipping: shippingCost ?? 0,
      discount: discount?.amount ?? 0,
    });

    // Que la pantalla de gracias sepa que el envío se cobra aparte. Va por
    // sessionStorage porque volviendo de Mercado Pago no hay estado del
    // router: la clienta acaba de pagar y tiene que leer ahí que falta un
    // segundo cobro.
    guardarEnvioACoordinar(envioACoordinar);

    const orderNumber = orderId.slice(0, 8).toUpperCase();

    // Mercado Pago: creamos la preferencia en el servidor y redirigimos.
    // No vaciamos el carrito acá por si el pago se rechaza o se abandona;
    // se limpia al volver con pago aprobado.
    if (data.pago === "mp") {
      const { data: pref, error: fnError } = await supabase.functions.invoke(
        "create-preference",
        { body: { orderId } },
      );

      if (fnError || !pref?.init_point) {
        trackCheckoutError("No conectó con Mercado Pago");
        setSubmitError({
          titulo: "No pudimos conectar con Mercado Pago",
          ayuda: `Probá de nuevo, o volvé y elegí transferencia${
            transferencia?.conviene
              ? ` — que además te deja ${promos.transferencia.percent}% off`
              : ""
          }. El pedido ya quedó guardado.`,
        });
        return;
      }

      window.location.href = pref.init_point as string;
      return;
    }

    // Transferencia: no hay pasarela, confirmamos directo.
    // El mail con los datos bancarios y el plazo de 48 h lo arma el servidor
    // a partir de la orden — acá solo se dispara. Si falla, la pantalla de
    // gracias igual los muestra, así que no bloqueamos la compra por esto.
    void supabase.functions.invoke("order-email", {
      body: { orderId, kind: "transferencia" },
    });

    clearCart();
    navigate("/checkout/exito", {
      state: {
        orderNumber,
        nombre: data.nombre,
        email: data.email,
        pago: data.pago,
        total,
      },
    });
  };

  // scroll-mt: marquesina + header en desktop, header + categorías en mobile
  const fieldset = "scroll-mt-32 rounded-2xl bg-white p-6 sm:p-8";
  const legend =
    "mb-6 flex items-center gap-3 text-2xl font-bold focus-visible:outline-none";

  return (
    <div className="px-5 py-12 sm:px-8 md:py-16 lg:px-12">
      <Seo title="Checkout" path="/checkout" noindex />
      <div className="mx-auto max-w-6xl">
        <p className="mb-3 font-mono text-xs font-medium uppercase tracking-widest">
          ✦ Checkout
        </p>
        <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">
          Ya casi es{" "}
          <em className="font-serif font-normal italic text-frambuesa">tuyo</em>
        </h1>

        {/* Indicador de pasos */}
        <ol className="mt-8 flex gap-2 sm:gap-4" aria-label="Pasos del checkout">
          {STEPS.map((s) => (
            <li key={s.number}>
              <button
                type="button"
                onClick={() => goToStep(s.number)}
                aria-current={step === s.number ? "step" : undefined}
                className="flex items-center gap-2"
              >
                <span
                  className={cn(
                    "flex h-9 w-9 items-center justify-center rounded-full font-mono text-sm font-medium transition-colors",
                    step === s.number && "bg-ink text-cream",
                    step > s.number && "bg-verde",
                    step < s.number && "border border-ink/25 bg-transparent",
                  )}
                >
                  {step > s.number ? "✓" : s.number}
                </span>
                <span
                  className={cn(
                    "font-mono text-xs uppercase tracking-widest",
                    step === s.number ? "font-medium" : "text-ink/65",
                  )}
                >
                  {s.label}
                </span>
              </button>
            </li>
          ))}
        </ol>

        <div className="mt-10 grid gap-10 lg:grid-cols-[1fr_380px] lg:items-start">
          <form onSubmit={handleSubmit(onSubmit)} noValidate>
            {/* Paso 1 — Contacto */}
            {step === 1 && (
              <fieldset className={fieldset}>
                <legend className="sr-only">Contacto</legend>
                <h2 ref={tituloPaso} tabIndex={-1} className={legend}>
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-amarillo font-mono text-sm">
                    1
                  </span>
                  Contacto
                </h2>
                <div className="grid gap-4 sm:grid-cols-2">
                  <TextField
                    label="Email"
                    id="email"
                    type="email"
                    autoComplete="email"
                    placeholder="tu@email.com"
                    error={errors.email?.message}
                    className="sm:col-span-2"
                    {...register("email")}
                  />
                  <TextField
                    label="Teléfono"
                    id="telefono"
                    type="tel"
                    autoComplete="tel"
                    placeholder="11 5555 5555"
                    error={errors.telefono?.message}
                    className="sm:col-span-2"
                    {...register("telefono")}
                  />
                  <TextField
                    label="Nombre"
                    id="nombre"
                    autoComplete="given-name"
                    error={errors.nombre?.message}
                    {...register("nombre")}
                  />
                  <TextField
                    label="Apellido"
                    id="apellido"
                    autoComplete="family-name"
                    error={errors.apellido?.message}
                    {...register("apellido")}
                  />
                </div>
                <Button
                  type="button"
                  onClick={() => goToStep(2)}
                  className="mt-8"
                >
                  Continuar ✦
                </Button>
              </fieldset>
            )}

            {/* Paso 2 — Envío */}
            {step === 2 && (
              <fieldset className={fieldset}>
                <legend className="sr-only">Envío</legend>
                <h2 ref={tituloPaso} tabIndex={-1} className={legend}>
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-amarillo font-mono text-sm">
                    2
                  </span>
                  Envío
                </h2>
                {/* Primero el código postal: es lo único que hace falta para
                    cotizar, así el precio de cada envío aparece antes de
                    pedir calle, ciudad y provincia. */}
                <p className="mb-3 font-mono text-xs font-medium uppercase tracking-widest">
                  ✧ ¿A dónde va?
                </p>

                {esRetiro ? (
                  <div className="rounded-xl bg-verde/20 p-5">
                    <p className="font-mono text-xs font-medium uppercase tracking-widest">
                      ✦ Lo retirás vos
                    </p>
                    <p className="mt-3 text-sm leading-relaxed">
                      {puntoRetiro?.direccion ?? SITE.retiro.direccion}
                      <br />
                      {puntoRetiro?.horario ?? SITE.retiro.horario}
                    </p>
                    <p className="mt-3 text-xs leading-relaxed text-ink/70">
                      No hace falta que cargues una dirección: te avisamos apenas
                      esté listo para retirar.
                    </p>
                    <button
                      type="button"
                      onClick={volverAlEnvio}
                      className="mt-4 font-mono text-xs font-medium uppercase tracking-widest underline underline-offset-4 transition-colors hover:text-ink/70"
                    >
                      Prefiero que me lo envíen →
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:gap-4">
                      <TextField
                        label="Código postal"
                        id="cp"
                        inputMode="numeric"
                        autoComplete="postal-code"
                        placeholder="Ej. 3000"
                        error={errors.cp?.message}
                        className="sm:w-44"
                        {...register("cp")}
                      />
                      {opcionRetiro && (
                        <div className="flex items-center gap-4 sm:mt-[22px]">
                          <span className="hidden font-serif text-lg italic text-ink/70 sm:inline">
                            o
                          </span>
                          <Button
                            type="button"
                            variant="secondary"
                            onClick={elegirRetiro}
                            className="w-full px-6 sm:w-auto"
                          >
                            Lo retiro en el depósito
                          </Button>
                        </div>
                      )}
                    </div>
                    {hasLiveOptions && !cpCompleto && (
                      <p className="mt-3 text-[11px] leading-relaxed text-ink/65">
                        Con el código postal cotizamos el envío antes de
                        pedirte el resto de la dirección.
                      </p>
                    )}

                    <p className="mb-3 mt-8 font-mono text-xs font-medium uppercase tracking-widest">
                      ✧ ¿Cómo lo recibís?
                    </p>
                    {llegaALaRebaja && (
                      <p className="mb-3 rounded-xl bg-verde/20 px-4 py-3 text-xs leading-relaxed">
                        ✦ Tu compra tiene{" "}
                        <strong>
                          {envios.costoRebajado > 0
                            ? `envío a ${formatPrice(envios.costoRebajado)}`
                            : "envío gratis"}
                        </strong>
                        .
                      </p>
                    )}
                    {faltaParaRebaja !== null &&
                      (envios.costoRebajado === 0 || ahorroEnvio > 0) && (
                      <p className="mb-3 rounded-xl bg-white px-4 py-3 text-xs leading-relaxed">
                        ✦ Agregando {formatPrice(faltaParaRebaja)} más,{" "}
                        {envios.costoRebajado > 0 ? (
                          <>
                            pagás{" "}
                            <strong>{formatPrice(envios.costoRebajado)}</strong>{" "}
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
                    <div className="space-y-3">
                      {opcionesDeEnvio.map((option) => (
                        <label
                          key={option.id}
                          className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border border-ink/20 p-4 transition-colors hover:border-ink has-[:checked]:border-ink has-[:checked]:bg-amarillo/40"
                        >
                          <span className="flex items-center gap-3">
                            <input
                              type="radio"
                              value={option.id}
                              className="h-4 w-4 accent-ink"
                              {...register("envio")}
                            />
                            <span>
                              <span className="block text-sm font-bold">
                                {option.label}
                              </span>
                              <span className="block text-xs text-ink/70">
                                {option.detail}
                              </span>
                            </span>
                          </span>
                          <span
                            className={cn(
                              "whitespace-nowrap font-mono text-sm font-medium tracking-wider",
                              (costFor(option) === null ||
                                (option.mode === "vivo" && !cpCompleto)) &&
                                "text-ink/65",
                            )}
                          >
                            {priceLabel(option)}
                          </span>
                        </label>
                      ))}
                    </div>
                    {/* La opción de arriba ya dice cómo sigue (WhatsApp, antes
                        de despachar): acá va solo lo que cambia en el pago. */}
                    {envioACoordinar && (
                      <p className="mt-3 rounded-xl bg-amarillo/30 px-4 py-3 text-xs leading-relaxed">
                        ✦ Ahora pagás solo los productos. El envío se cobra aparte.
                      </p>
                    )}
                    {errors.envio && (
                      <p className="mt-2 text-xs font-semibold text-orange-ink">
                        ✕ {errors.envio.message}
                      </p>
                    )}

                    <p className="mb-3 mt-8 font-mono text-xs font-medium uppercase tracking-widest">
                      ✧ ¿A qué dirección?
                    </p>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <TextField
                        label="Dirección"
                        id="direccion"
                        autoComplete="street-address"
                        placeholder="Calle y número, piso, depto"
                        error={errors.direccion?.message}
                        className="sm:col-span-2"
                        {...register("direccion")}
                      />
                      <TextField
                        label="Ciudad"
                        id="ciudad"
                        autoComplete="address-level2"
                        error={errors.ciudad?.message}
                        {...register("ciudad")}
                      />
                      <SelectField
                        label="Provincia"
                        id="provincia"
                        autoComplete="address-level1"
                        error={errors.provincia?.message}
                        {...register("provincia")}
                      >
                        <option value="">Elegí una provincia…</option>
                        {PROVINCIAS.map((provincia) => (
                          <option key={provincia} value={provincia}>
                            {provincia}
                          </option>
                        ))}
                      </SelectField>
                    </div>
                  </>
                )}

                <div className="mt-8 flex gap-4">
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => setStep(1)}
                  >
                    ← Volver
                  </Button>
                  <Button type="button" onClick={() => goToStep(3)}>
                    Continuar ✦
                  </Button>
                </div>
              </fieldset>
            )}

            {/* Paso 3 — Pago */}
            {step === 3 && (
              <fieldset className={fieldset}>
                <legend className="sr-only">Pago</legend>
                <h2 ref={tituloPaso} tabIndex={-1} className={legend}>
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-amarillo font-mono text-sm">
                    3
                  </span>
                  Pago
                </h2>

                <input type="hidden" {...register("pago")} />

                <TextareaField
                  label="Notas del pedido (opcional)"
                  id="notas"
                  rows={3}
                  placeholder="Algo que quieras contarnos: instrucciones de entrega, un pedido especial, lo que sea."
                  error={errors.notas?.message}
                  className="mb-6"
                  {...register("notas")}
                />

                <div role="tablist" aria-label="Método de pago" className="flex gap-2">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={pagoSel === "mp"}
                    onClick={() => setValue("pago", "mp")}
                    className={cn(
                      "rounded-full border px-5 py-2 font-mono text-xs font-medium uppercase tracking-widest transition-colors",
                      pagoSel === "mp"
                        ? "border-ink bg-ink text-cream"
                        : "border-ink/25 bg-transparent hover:border-ink",
                    )}
                  >
                    Mercado Pago
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={pagoSel === "transferencia"}
                    onClick={() => setValue("pago", "transferencia")}
                    className={cn(
                      "rounded-full border px-5 py-2 font-mono text-xs font-medium uppercase tracking-widest transition-colors",
                      pagoSel === "transferencia"
                        ? "border-ink bg-ink text-cream"
                        : "border-ink/25 bg-transparent hover:border-ink",
                    )}
                  >
                    Transferencia
                  </button>
                </div>

                {pagoSel === "mp" ? (
                  <div className="mt-6 rounded-2xl bg-celeste p-6">
                    <p className="text-sm leading-relaxed">
                      Te llevamos a Mercado Pago para pagar con tarjeta de
                      crédito, débito o efectivo en puntos de pago. Volvés acá
                      con todo resuelto.
                    </p>
                    <Button
                      type="submit"
                      disabled={isSubmitting}
                      className="mt-6 w-full py-4 disabled:cursor-wait disabled:opacity-60"
                    >
                      {isSubmitting
                        ? "Guardando pedido…"
                        : "Pagar con Mercado Pago ✦"}
                    </Button>
                    <p className="mt-2 text-center font-mono text-[10px] uppercase tracking-widest text-ink/65">
                      Pago procesado por Mercado Pago — no guardamos datos de tu
                      tarjeta
                    </p>
                  </div>
                ) : faltanDatosBancarios(banco) ? (
                  // La lectura de /admin/pagos no reintenta: si falla, antes
                  // se veía "Transferí a [ALIAS]". Mejor pedirlos que
                  // inventarlos.
                  <div className="mt-6 rounded-2xl bg-lila p-6">
                    <p className="text-sm leading-relaxed">
                      No pudimos cargar los datos para transferir. Confirmá el
                      pedido igual y escribinos por WhatsApp al{" "}
                      <span className="font-mono font-medium">
                        {SITE.whatsapp}
                      </span>
                      : te los pasamos y te lo reservamos 48 horas.
                    </p>
                    <Button
                      type="submit"
                      disabled={isSubmitting}
                      className="mt-6 w-full py-4 disabled:cursor-wait disabled:opacity-60"
                    >
                      {isSubmitting ? "Guardando pedido…" : "Confirmar pedido ✦"}
                    </Button>
                  </div>
                ) : (
                  <div className="mt-6 rounded-2xl bg-lila p-6">
                    <p className="text-sm leading-relaxed">
                      Transferí el total y mandanos el comprobante por WhatsApp.
                      Te reservamos el pedido por 48 horas.
                    </p>
                    <dl className="mt-4 space-y-1.5 font-mono text-xs tracking-wider">
                      <div className="flex justify-between gap-4">
                        <dt className="uppercase text-ink/70">Banco</dt>
                        <dd>{banco.banco}</dd>
                      </div>
                      <div className="flex justify-between gap-4">
                        <dt className="uppercase text-ink/70">Titular</dt>
                        <dd>{banco.titular}</dd>
                      </div>
                      <div className="flex justify-between gap-4">
                        <dt className="uppercase text-ink/70">CUIT</dt>
                        <dd>{banco.cuit}</dd>
                      </div>
                      <div className="flex justify-between gap-4">
                        <dt className="uppercase text-ink/70">CBU</dt>
                        <dd className="break-all">{banco.cbu}</dd>
                      </div>
                      <div className="flex justify-between gap-4">
                        <dt className="uppercase text-ink/70">Alias</dt>
                        <dd>{banco.alias}</dd>
                      </div>
                      {/* El comprobante va por WhatsApp: el número tiene que
                          estar al lado del CBU, no en otra página. */}
                      <div className="flex justify-between gap-4 border-t border-ink/15 pt-1.5">
                        <dt className="uppercase text-ink/70">WhatsApp</dt>
                        <dd>{SITE.whatsapp}</dd>
                      </div>
                    </dl>
                    <Button
                      type="submit"
                      disabled={isSubmitting}
                      className="mt-6 w-full py-4 disabled:cursor-wait disabled:opacity-60"
                    >
                      {isSubmitting ? "Guardando pedido…" : "Confirmar pedido ✦"}
                    </Button>
                  </div>
                )}

                {submitError && (
                  <div
                    className="mt-4 rounded-2xl bg-orange p-5 text-cream"
                    role="alert"
                  >
                    <p className="text-sm font-semibold">
                      ✕ {submitError.titulo}
                    </p>
                    <p className="mt-2 text-sm leading-relaxed">
                      {submitError.ayuda}
                    </p>
                    <a
                      href={checkoutWhatsappUrl(
                        watch(),
                        resolved,
                        subtotal,
                        discount,
                        shippingCost,
                        total,
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-4 inline-flex rounded-full bg-cream px-6 py-2.5 font-mono text-xs font-medium uppercase tracking-widest text-ink transition-colors hover:bg-white"
                    >
                      Seguir por WhatsApp ✦
                    </a>
                  </div>
                )}

                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setStep(2)}
                  className="mt-6"
                >
                  ← Volver
                </Button>
              </fieldset>
            )}
          </form>

          {/* Resumen del pedido */}
          <aside className="lg:sticky lg:top-28">
            <Card className="p-6">
              <h2 className="font-mono text-sm font-medium uppercase tracking-widest">
                ✦ Tu pedido
              </h2>
              <ul className="mt-4 space-y-3">
                {resolved.map(({ key, product, variant, qty }) => (
                  <li key={key} className="flex items-center gap-3">
                    <ProductImage
                      image={product.images[0]}
                      alt=""
                      className="aspect-square w-12 shrink-0 rounded-lg"
                    />
                    <span className="flex-1 text-xs font-bold leading-snug">
                      {product.name}
                      <span className="block font-mono font-normal text-ink/65">
                        {variant ? `${variant.label} · x${qty}` : `x${qty}`}
                      </span>
                    </span>
                    <span className="font-mono text-xs tracking-wider">
                      {formatPrice(product.price * qty)}
                    </span>
                  </li>
                ))}
              </ul>

              {/* Cupón: plegado hasta que haga falta. El aside está fuera del
                  <form>, así que Enter acá no confirma el pedido. */}
              <div className="mt-5 border-t border-ink/15 pt-4">
                {cupon ? (
                  <div>
                    <div className="flex items-center justify-between gap-3">
                      <p className="font-mono text-xs uppercase tracking-widest">
                        ✦ Cupón{" "}
                        <span className="font-medium">{cupon.code}</span>
                      </p>
                      <button
                        type="button"
                        onClick={quitarCupon}
                        className="font-mono text-[11px] uppercase tracking-widest text-ink/65 underline-offset-4 transition-colors hover:text-ink hover:underline"
                      >
                        Quitar
                      </button>
                    </div>
                    {cuponPerdio && discount && (
                      <p className="mt-2 text-xs leading-relaxed text-ink/65">
                        La promo &ldquo;{discount.label}&rdquo; te descuenta
                        más que el cupón, así que se aplica esa. El cupón queda
                        sin usar.
                      </p>
                    )}
                    {envioGratisPorCupon && (
                      <p className="mt-2 text-xs leading-relaxed text-ink/65">
                        El envío va sin cargo, sea retiro o envío. No te
                        cobramos nada aparte.
                      </p>
                    )}
                  </div>
                ) : !cuponAbierto ? (
                  <button
                    type="button"
                    onClick={() => setCuponAbierto(true)}
                    aria-expanded={false}
                    aria-controls="cupon-campo"
                    className="font-mono text-xs uppercase tracking-widest underline-offset-4 transition-colors hover:underline"
                  >
                    ¿Tenés un cupón? +
                  </button>
                ) : (
                  <div id="cupon-campo">
                    <label
                      htmlFor="cupon"
                      className="mb-1.5 block font-mono text-xs font-medium uppercase tracking-widest"
                    >
                      Cupón
                    </label>
                    <div className="flex gap-2">
                      <input
                        id="cupon"
                        type="text"
                        value={codigoCupon}
                        onChange={(event) => {
                          setCodigoCupon(event.target.value);
                          setCuponError(null);
                        }}
                        onKeyDown={(event) => {
                          if (event.key === "Enter") {
                            event.preventDefault();
                            void aplicarCupon();
                          }
                        }}
                        placeholder="Código"
                        autoCapitalize="characters"
                        autoComplete="off"
                        spellCheck={false}
                        aria-invalid={cuponError ? true : undefined}
                        aria-describedby={cuponError ? "cupon-error" : undefined}
                        className={cn(
                          "min-w-0 flex-1 rounded-lg border bg-transparent px-4 py-3 font-mono text-sm uppercase tracking-wider placeholder:normal-case placeholder:tracking-normal placeholder:text-ink/65",
                          "transition-colors focus:border-ink focus:outline-none",
                          cuponError ? "border-orange" : "border-ink/25",
                        )}
                      />
                      <button
                        type="button"
                        onClick={() => void aplicarCupon()}
                        disabled={validandoCupon || !codigoCupon.trim()}
                        className="shrink-0 rounded-full bg-ink px-5 py-3 font-mono text-xs font-medium uppercase tracking-widest text-cream transition-colors hover:bg-ink/80 disabled:cursor-default disabled:opacity-60"
                      >
                        {validandoCupon ? "…" : "Aplicar"}
                      </button>
                    </div>
                    {cuponError && (
                      <p
                        id="cupon-error"
                        role="alert"
                        className="mt-1.5 text-xs font-semibold text-orange"
                      >
                        ✕ {cuponError}
                      </p>
                    )}
                  </div>
                )}
              </div>

              <dl className="mt-4 space-y-1.5 border-t border-ink/15 pt-4 font-mono text-sm tracking-wider">
                <div className="flex justify-between">
                  <dt className="text-xs uppercase">Subtotal</dt>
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
                  <dt className="text-xs uppercase">Envío</dt>
                  <dd className="text-right">
                    {shippingCost === undefined
                      ? "Lo elegís en el paso 2"
                      : shippingCost === null
                        ? "A coordinar"
                        : shippingCost === 0
                          ? envioGratisPorCupon
                            ? "Gratis · cupón"
                            : "Gratis"
                          : formatPrice(shippingCost)}
                  </dd>
                </div>
                <div className="flex justify-between border-t border-ink/15 pt-2 text-base font-medium">
                  <dt className="uppercase">Total</dt>
                  <dd>{formatPrice(total)}</dd>
                </div>
              </dl>

              {envioACoordinar && (
                <p className="mt-3 text-xs leading-relaxed text-ink/65">
                  El total es de los productos. El envío se cobra aparte.
                </p>
              )}

              {/* Con transferencia elegida, si conviene ya se ve en el
                  descuento de arriba; si no, hay que decir por qué no baja. */}
              {pagoSel !== "transferencia" ? (
                <p className="mt-4 text-xs leading-relaxed text-ink/65">
                  {cuotas.detail}. {transferencia?.texto}
                </p>
              ) : (
                transferencia?.conviene === false && (
                  <p className="mt-4 text-xs leading-relaxed text-ink/65">
                    {transferencia.texto}
                  </p>
                )
              )}

              <a
                href={checkoutWhatsappUrl(
                  watch(),
                  resolved,
                  subtotal,
                  discount,
                  shippingCost,
                  total,
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-4 flex w-full items-center justify-center rounded-full border border-ink px-6 py-3 font-mono text-[11px] font-medium uppercase tracking-widest transition-colors hover:bg-ink hover:text-cream"
              >
                ¿Dudas? Cerrá el pedido por WhatsApp
              </a>
            </Card>
          </aside>
        </div>
      </div>
    </div>
  );
}
