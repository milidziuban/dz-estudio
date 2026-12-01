import { useMemo } from "react";
import { useProducts } from "../hooks/useProducts";
import { useStoreSettings } from "../hooks/useStoreSettings";
import { combosDisponibles } from "../lib/home-grupos";
import { comboLabel, DEFAULT_PROMOS } from "../lib/promos";
import ProductShelf from "./ProductShelf";

/** Los combos armados (slug `combo-`), entre el catálogo y los regalos. Sin
 *  combos con stock no se renderiza. */
export default function Combos() {
  const { data: products = [], isLoading } = useProducts();
  const { data: settings } = useStoreSettings();
  const promos = settings?.marketing.promos ?? DEFAULT_PROMOS;

  const combos = useMemo(() => combosDisponibles(products), [products]);

  if (isLoading || combos.length === 0) return null;

  return (
    <section
      id="combos"
      aria-labelledby="combos-titulo"
      className="scroll-mt-24 px-5 pb-16 sm:px-8 md:pb-24 lg:px-12"
    >
      <div className="mx-auto max-w-6xl">
        <div className="mb-10">
          <p className="mb-3 font-mono text-xs font-medium uppercase tracking-widest">
            ✦ Para llevar juntos
          </p>
          <h2
            id="combos-titulo"
            className="text-3xl font-bold tracking-tight sm:text-4xl md:text-5xl"
          >
            Combos{" "}
            <em className="font-serif font-normal italic text-orange-ink">
              armados
            </em>
          </h2>
          {promos.combo.enabled && (
            <p className="mt-4 max-w-md text-sm leading-relaxed">
              O armalo a tu gusto: {comboLabel(promos)}.
            </p>
          )}
        </div>

        <ProductShelf
          grupo={{
            id: "combos",
            titulo: "Listos para",
            acento: "llevar",
            acentoClase: "text-orange-ink",
            productos: combos,
          }}
          nota={`${combos.length} ${combos.length === 1 ? "combo" : "combos"}`}
        />
      </div>
    </section>
  );
}
