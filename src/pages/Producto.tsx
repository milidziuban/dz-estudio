import { useEffect, useRef, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import BuyBar from "../components/BuyBar";
import Button from "../components/Button";
import ProductCard from "../components/ProductCard";
import ProductImage from "../components/ProductImage";
import Seo from "../components/Seo";
import Tag from "../components/Tag";
import { CATEGORY_LABEL, esDeLaTienda, rutaDeProducto } from "../data/products";
import { useCart } from "../hooks/useCart";
import { useEnvioNacional } from "../hooks/useEnvioNacional";
import { useInstallments } from "../hooks/useInstallments";
import { useProducts } from "../hooks/useProducts";
import { useStoreSettings } from "../hooks/useStoreSettings";
import { trackAddToCart, trackViewItem } from "../lib/analytics";
import { productoWhatsappUrl } from "../lib/whatsapp";
import { cn } from "../lib/cn";
import { COLOR_HEX } from "../lib/colors";
import { envioFrase } from "../lib/envio-texto";
import { formatPrice } from "../lib/format";
import { PLIEGO_PATH } from "../lib/pliego";
import {
  comboBanner,
  DEFAULT_PROMOS,
  precioPorTransferencia,
} from "../lib/promos";
import {
  avisoDeUnidades,
  topeDeCantidad,
  unidadesDisponibles,
} from "../lib/stock";
import { SITE } from "../lib/site";
import {
  abs,
  productBreadcrumbJsonLd,
  productJsonLd,
} from "../lib/structured-data";

const DETAILS = [
  { key: "medidas", label: "Medidas" },
  { key: "peso", label: "Peso" },
  { key: "material", label: "Material" },
  { key: "cuidados", label: "Cuidados" },
] as const;

export default function Producto() {
  const { slug } = useParams<{ slug: string }>();
  const { data: products = [], isLoading } = useProducts();
  // Porcentaje y mínimo del combo salen del panel, no del código
  const { data: settings } = useStoreSettings();
  const promos = settings?.marketing.promos ?? DEFAULT_PROMOS;
  const cuotas = useInstallments();
  const envio = useEnvioNacional();

  const [qty, setQty] = useState(1);
  const [imgIdx, setImgIdx] = useState(0);
  const [variantId, setVariantId] = useState<string | undefined>();
  const addToCart = useCart((s) => s.add);
  const openCart = useCart((s) => s.open);

  // Barra fija de comprar en mobile: se muestra cuando el botón de verdad ya
  // quedó arriba, y se esconde al llegar al final para no taparle el footer.
  const addRef = useRef<HTMLDivElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const [mostrarBarra, setMostrarBarra] = useState(false);

  const product = products.find((p) => p.slug === slug);

  // Al cambiar de producto, arrancamos con la primera variante que tenga
  // stock — si todas están agotadas, con la primera nomás.
  useEffect(() => {
    const variants = product?.variants;
    setVariantId(
      variants?.find((v) => v.inStock !== false)?.id ?? variants?.[0]?.id,
    );
    setImgIdx(0);
    setQty(1);
  }, [product?.slug, product?.variants]);

  // `view_item` una vez por ficha abierta. Va atado al slug y no a la variante
  // elegida: cambiar de color no es haber mirado otro producto.
  useEffect(() => {
    if (product) trackViewItem(product);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product?.slug]);

  // La barra aparece cuando el botón de verdad ya quedó arriba y se va cuando
  // termina la ficha, para no taparle el footer. Esos dos bordes son
  // exactamente los que el observer mira, así que no hace falta escuchar el
  // scroll: entre uno y otro no hay nada que cambiar.
  useEffect(() => {
    const boton = addRef.current;
    const final = endRef.current;
    if (!boton || !final) return;

    // Se calcula sobre las dos posiciones, no sobre el `isIntersecting` del
    // que avisó: abajo del pliegue el botón tampoco se ve, y ahí la barra
    // sobra. Del final alcanza con que haya asomado — si se mirara solo si
    // está en pantalla, al llegar al footer la barra volvería a aparecer.
    const medir = () => {
      const yaPaso = boton.getBoundingClientRect().bottom < 0;
      const enElFinal = final.getBoundingClientRect().top < window.innerHeight;
      setMostrarBarra(yaPaso && !enElFinal);
    };

    const obs = new IntersectionObserver(medir);
    obs.observe(boton);
    obs.observe(final);
    window.addEventListener("resize", medir);
    return () => {
      obs.disconnect();
      window.removeEventListener("resize", medir);
    };
  }, [product?.slug]);

  if (isLoading) {
    return (
      <p
        className="animate-pulse px-5 py-24 text-center font-mono text-sm uppercase tracking-widest"
        role="status"
      >
        ✦ Cargando…
      </p>
    );
  }

  if (!product) {
    return (
      <div className="px-5 py-24 text-center">
        <p className="font-serif text-3xl italic">
          Este producto ya no está ✧
        </p>
        <p className="mt-3">Edición limitada: cuando se van, se van.</p>
        <Link
          to="/tienda"
          className="mt-8 inline-block font-mono text-xs font-medium uppercase tracking-widest underline decoration-2 underline-offset-4"
        >
          ← Volver a la tienda
        </Link>
      </div>
    );
  }

  // Pliego tiene su propia ficha, con su diseño: un link viejo a
  // /producto/bandeja lleva a /pliego/bandeja.
  if (!esDeLaTienda(product)) {
    return <Navigate to={rutaDeProducto(product)} replace />;
  }

  // Primero los de la misma categoría, después el resto. Pliego y los
  // textiles no se mezclan: cada uno sugiere solo de su lado.
  const related = [...products]
    .filter((p) => p.slug !== product.slug)
    .filter((p) => esDeLaTienda(p) === esDeLaTienda(product))
    .sort(
      (a, b) =>
        Number(b.category === product.category) -
        Number(a.category === product.category),
    )
    .slice(0, 3);

  const selectedVariant = product.variants?.find((v) => v.id === variantId);
  const variantSoldOut = selectedVariant?.inStock === false;
  const canAdd = product.inStock && !variantSoldOut;

  // Cuántas se pueden pedir de esta variante. El selector frena acá, así la
  // clienta no llega al final del checkout con 5 de algo que tiene 3.
  const disponibles = unidadesDisponibles(product, selectedVariant);
  const tope = topeDeCantidad(disponibles);
  const aviso = canAdd ? avisoDeUnidades(disponibles) : null;
  // Puede quedar arriba del tope si se cambió a una variante con menos stock.
  const qtyEnRango = Math.min(qty, tope);
  // null si a esta categoría no le corre el combo
  const avisoCombo = comboBanner(product.category, promos);
  const precioTransferencia = precioPorTransferencia(product, promos);

  const handleAdd = () => {
    addToCart(product.slug, variantId, qtyEnRango, tope);
    trackAddToCart(product, selectedVariant, qtyEnRango);
    openCart();
  };

  return (
    <div className="px-5 py-12 sm:px-8 md:py-16 lg:px-12">
      <Seo
        title={product.name}
        description={product.description}
        image={abs(product.images[0].src)}
        path={`/producto/${product.slug}`}
        jsonLd={[productJsonLd(product), productBreadcrumbJsonLd(product)]}
      />
      <div className="mx-auto max-w-6xl">
        <Link
          to={esDeLaTienda(product) ? "/tienda" : PLIEGO_PATH}
          className="font-mono text-xs font-medium uppercase tracking-widest underline decoration-1 underline-offset-4 transition-colors hover:text-frambuesa"
        >
          {esDeLaTienda(product) ? "← Volver a la tienda" : "← Volver a Pliego"}
        </Link>

        <div className="mt-8 grid gap-10 md:grid-cols-2 md:gap-14">
          {/* Galería — min-w-0 para que una fila de miniaturas larga no
              ensanche la columna en mobile */}
          <div className="min-w-0">
            <div className="relative overflow-hidden rounded-2xl">
              <ProductImage
                image={product.images[imgIdx]}
                alt={`${product.name} — vista ${imgIdx + 1}`}
                className="aspect-square"
                priority
              />
            </div>
            {product.images.length > 1 && (
              <div className="mt-4 flex gap-2 sm:gap-3">
                {product.images.map((image, i) => (
                  <button
                    key={image.src}
                    type="button"
                    aria-label={`Ver foto ${i + 1}`}
                    aria-pressed={imgIdx === i}
                    onClick={() => setImgIdx(i)}
                    className={cn(
                      "min-w-0 max-w-20 flex-1 basis-0 overflow-hidden rounded-lg transition-all",
                      imgIdx === i
                        ? "ring-1 ring-ink ring-offset-2 ring-offset-cream"
                        : "opacity-60 hover:opacity-100",
                    )}
                  >
                    <ProductImage
                      image={image}
                      alt=""
                      className="aspect-square"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Info */}
          <div className="min-w-0">
            <Tag>{CATEGORY_LABEL[product.category]}</Tag>
            {product.visible === false && (
              <span className="ml-2 inline-flex rounded-full bg-ink px-3 py-1 font-mono text-[11px] uppercase tracking-widest text-cream">
                Oculto · solo lo ves vos
              </span>
            )}

            <h1
              data-despejar
              className="mt-5 text-3xl font-bold leading-tight tracking-tight sm:text-4xl"
            >
              {product.name}
            </h1>

            <p className="mt-4 font-mono text-2xl font-medium tracking-wider">
              {formatPrice(product.price)}
            </p>
            {precioTransferencia !== null && (
              <p className="mt-1.5 font-mono text-sm uppercase tracking-wider">
                {formatPrice(precioTransferencia)} por transferencia
              </p>
            )}
            <p className="mt-1 font-mono text-xs uppercase tracking-widest text-ink/65">
              {cuotas.label}
            </p>

            {avisoCombo && (
              <p className="mt-5 rounded-xl bg-amarillo px-4 py-3 text-sm leading-relaxed">
                ✦ {avisoCombo}.
              </p>
            )}

            {product.description && (
              <p className="mt-6 leading-relaxed">{product.description}</p>
            )}

            {/* Variantes */}
            {product.variants && (
              <fieldset className="mt-8">
                <legend className="mb-3 font-mono text-xs font-medium uppercase tracking-widest">
                  ✿ Color
                </legend>
                <div className="flex flex-wrap gap-2">
                  {product.variants.map((variant) => {
                    const soldOut = variant.inStock === false;
                    return (
                      <button
                        key={variant.id}
                        type="button"
                        aria-pressed={variantId === variant.id}
                        disabled={soldOut}
                        onClick={() => setVariantId(variant.id)}
                        title={soldOut ? "Sin stock" : undefined}
                        className={cn(
                          "flex items-center gap-2 rounded-full border px-4 py-2 font-mono text-[11px] font-medium uppercase tracking-widest transition-colors",
                          soldOut
                            ? "cursor-not-allowed border-ink/15 text-ink/65"
                            : variantId === variant.id
                              ? "border-ink bg-ink text-cream"
                              : "border-ink/25 hover:border-ink",
                        )}
                      >
                        <span
                          aria-hidden="true"
                          className={cn(
                            "h-3.5 w-3.5 rounded-full border border-ink/20",
                            soldOut && "opacity-40",
                          )}
                          style={{ backgroundColor: COLOR_HEX[variant.color] }}
                        />
                        {variant.label}
                        {soldOut && " · sin stock"}
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            )}

            {/* Cantidad + carrito */}
            <div
              ref={addRef}
              // Lo lee WhatsappFlotante para no quedar encima
              data-despejar
              className="mt-8 flex flex-col gap-4 sm:flex-row sm:items-center"
            >
              <div className="flex w-fit items-center rounded-full border border-ink/25">
                <button
                  type="button"
                  aria-label="Restar una unidad"
                  disabled={qtyEnRango <= 1}
                  onClick={() => setQty((q) => Math.max(1, q - 1))}
                  className="px-4 py-3 text-lg font-bold hover:text-frambuesa disabled:cursor-not-allowed disabled:text-ink/30 disabled:hover:text-ink/30"
                >
                  −
                </button>
                <span
                  className="min-w-10 text-center font-mono text-sm font-medium"
                  aria-live="polite"
                >
                  {qtyEnRango}
                </span>
                <button
                  type="button"
                  aria-label="Sumar una unidad"
                  disabled={qtyEnRango >= tope}
                  onClick={() => setQty((q) => Math.min(q + 1, tope))}
                  className="px-4 py-3 text-lg font-bold hover:text-frambuesa disabled:cursor-not-allowed disabled:text-ink/30 disabled:hover:text-ink/30"
                >
                  +
                </button>
              </div>
              <Button
                onClick={handleAdd}
                disabled={!canAdd}
                className="flex-1 py-4 text-base disabled:cursor-not-allowed disabled:opacity-50"
              >
                {canAdd ? "Agregar al carrito ✦" : "Sin stock"}
              </Button>
            </div>

            {aviso && (
              <p className="mt-3 font-mono text-xs uppercase tracking-widest text-frambuesa">
                ✦ {aviso}
              </p>
            )}

            {/* La objeción que más frena es "no sé si combina con lo que
                tengo", y se resuelve con una foto. El link queda medido como
                `contact_click` desde la ficha (ver Analytics.tsx). */}
            <a
              href={productoWhatsappUrl(product.name.split(" · ")[0], !canAdd)}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-4 inline-flex text-sm underline decoration-ink/30 underline-offset-4 transition-colors hover:decoration-ink"
            >
              {canAdd
                ? `¿No sabés si combina? Mandanos una foto de tu ${
                    product.category === "almohadones" ? "sillón" : "mesa"
                  } por WhatsApp`
                : "Se agotó. Escribinos y te avisamos cuando vuelva"}
            </a>

            {/* Envío y pago: lo que el cliente pregunta antes de comprar */}
            <ul className="mt-6 space-y-2 text-sm">
              <li className="flex gap-2.5">
                <span aria-hidden="true">✦</span>
                <span>{envioFrase(envio)}</span>
              </li>
              <li className="flex gap-2.5">
                <span aria-hidden="true">✧</span>
                <span>
                  Retiro gratis en {SITE.retiro.direccion}.{" "}
                  {SITE.retiro.horario}.
                </span>
              </li>
              <li className="flex gap-2.5">
                <span aria-hidden="true">✿</span>
                <span>
                  Tarjeta de crédito, débito, efectivo o transferencia. Cambios
                  dentro de 30 días.
                </span>
              </li>
            </ul>

            {/* Detalles */}
            <dl className="mt-10 border-t border-ink/15">
              {DETAILS.filter(({ key }) => product[key]).map(
                ({ key, label }) => (
                  <div key={key} className="border-b border-ink/15 py-4">
                    <dt className="font-mono text-xs font-medium uppercase tracking-widest">
                      ✧ {label}
                    </dt>
                    <dd className="mt-1.5 text-sm leading-relaxed">
                      {product[key]}
                    </dd>
                  </div>
                ),
              )}
            </dl>
          </div>
        </div>

        {/* Relacionados */}
        <section className="mt-20">
          <h2 className="mb-8 text-3xl font-bold tracking-tight sm:text-4xl">
            Va perfecto{" "}
            <em className="font-serif font-normal italic text-frambuesa">con</em>
          </h2>
          <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3">
            {related.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>

        <div ref={endRef} aria-hidden="true" className="h-px" />
      </div>

      <BuyBar
        visible={canAdd && mostrarBarra}
        name={product.name}
        price={product.price}
        qty={qtyEnRango}
        variantLabel={selectedVariant?.label}
        onAdd={handleAdd}
      />
    </div>
  );
}
