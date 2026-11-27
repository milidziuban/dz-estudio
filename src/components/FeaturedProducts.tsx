import Button from "./Button";
import ProductCard from "./ProductCard";
import { useProducts } from "../hooks/useProducts";

/** Lo más nuevo en la home; el resto del catálogo vive en /tienda.
 *  El orden es el del panel (/admin/productos), no el de esta lista. */
const DESTACADOS_HOME = new Set([
  "almohadones-remolino",
  "almohadones-meandro",
  "almohadones-llovizna",
  "almohadones-tramos",
  "lampara",
  "lampara-roja",
  "mantel-rayas-rosa-y-rojo-mediano",
  "individuales-celeste-y-verde",
  "individuales-rayas-rosa-y-rojo",
]);

export default function FeaturedProducts() {
  const { data = [], isLoading } = useProducts();
  const products = data.filter((product) => DESTACADOS_HOME.has(product.slug));

  return (
    <section
      id="productos"
      className="scroll-mt-24 px-5 pb-16 sm:px-8 md:pb-24 lg:px-12"
    >
      <div className="mx-auto max-w-6xl">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="mb-3 font-mono text-xs font-medium uppercase tracking-widest">
              ✦ Lo más nuevo
            </p>
            <h2 className="text-3xl font-bold tracking-tight sm:text-4xl md:text-5xl">
              Recién{" "}
              <em className="font-serif font-normal italic text-pink-ink">
                llegados
              </em>
            </h2>
          </div>
          <Button variant="secondary" to="/tienda">
            Ver todo el catálogo
          </Button>
        </div>

        {isLoading ? (
          <p
            className="animate-pulse py-20 text-center font-mono text-sm uppercase tracking-widest"
            role="status"
          >
            ✦ Cargando el catálogo…
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-5 sm:gap-6 lg:grid-cols-3 lg:gap-8">
            {products.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
