import {
  CATEGORY_INTRO,
  CATEGORY_LABEL,
  TIENDA_CATEGORIES,
} from "../data/products";
import { useProducts } from "../hooks/useProducts";
import { formatPrice } from "../lib/format";
import type { Product, TiendaCategory } from "../types/product";
import CollectionCard from "./CollectionCard";

const TAG_COLOR = {
  almohadones: "pink",
  individuales: "celeste",
  manteles: "pink",
  lamparas: "celeste",
} as const;

/** Solo las categorías con portada cargada en CATEGORY_INTRO. */
const CATEGORIES = TIENDA_CATEGORIES.filter(
  (category) => CATEGORY_INTRO[category],
);

/** "7 modelos · desde $23.500", o "3 packs · $8.700" si todos cuestan lo
 *  mismo. Vacío mientras carga el catálogo, para no mostrar un número viejo. */
function rotuloDeCategoria(
  products: Product[],
  category: TiendaCategory,
): string {
  const intro = CATEGORY_INTRO[category];
  const precios = products
    .filter((p) => p.category === category)
    .map((p) => p.price);
  if (!intro || !precios.length) return "";
  const [singular, plural] = intro.unidad;
  const cantidad = `${precios.length} ${precios.length === 1 ? singular : plural}`;
  const min = Math.min(...precios);
  const max = Math.max(...precios);
  return min === max
    ? `${cantidad} · ${formatPrice(min)}`
    : `${cantidad} · desde ${formatPrice(min)}`;
}

export default function Collections() {
  const { data: products = [] } = useProducts();

  return (
    <section className="px-5 py-16 sm:px-8 md:py-24 lg:px-12">
      <div className="mx-auto max-w-6xl">
        <p className="mb-3 font-mono text-xs font-medium uppercase tracking-widest">
          ✧ Dos lanzamientos
        </p>
        <h2 className="mb-10 max-w-2xl text-3xl font-bold tracking-tight sm:text-4xl md:text-5xl">
          Categorías
        </h2>

        <div className="grid gap-8 md:grid-cols-2 md:gap-6 lg:gap-8">
          {CATEGORIES.map((category) => {
            const intro = CATEGORY_INTRO[category];
            if (!intro) return null;
            return (
              <CollectionCard
                key={category}
                title={CATEGORY_LABEL[category]}
                description={intro.description}
                image={intro.image}
                imageAlt={intro.imageAlt}
                imageFit={intro.imageFit}
                imageWidth={intro.imageWidth}
                imageHeight={intro.imageHeight}
                colorB={intro.colorB}
                tagColor={TAG_COLOR[category]}
                tagLabel={rotuloDeCategoria(products, category)}
                to={`/tienda?categoria=${category}`}
              />
            );
          })}
        </div>
      </div>
    </section>
  );
}
