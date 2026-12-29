import { useMemo, useState } from "react";
import { esDeLaTienda } from "../data/products";
import { useProducts } from "../hooks/useProducts";
import { cn } from "../lib/cn";
import { gruposPorAmbiente, gruposPorColor } from "../lib/home-grupos";
import Button from "./Button";
import ProductShelf from "./ProductShelf";

type Vista = "color" | "ambiente";

const VISTAS: { id: Vista; label: string }[] = [
  { id: "color", label: "Por color" },
  { id: "ambiente", label: "Por ambiente" },
];

/** El catálogo de la home, ordenado en estantes: por color (azules, rojos y
 *  rosas, blanco y negro) o por ambiente (sillón, mesa). Cada producto aparece
 *  una sola vez por vista; las reglas de qué va dónde están en
 *  `lib/home-grupos.ts`. */
export default function FeaturedProducts() {
  const { data = [], isLoading } = useProducts();
  // Pliego tiene su propia página: no entra en los estantes de la home.
  const products = useMemo(() => data.filter(esDeLaTienda), [data]);
  const [vista, setVista] = useState<Vista>("color");

  const grupos = useMemo(
    () => (vista === "color" ? gruposPorColor(products) : gruposPorAmbiente(products)),
    [vista, products],
  );

  return (
    <section
      id="productos"
      className="scroll-mt-24 px-5 pb-16 sm:px-8 md:pb-24 lg:px-12"
    >
      <div className="mx-auto max-w-6xl">
        <div className="mb-10 flex flex-wrap items-end justify-between gap-6">
          <div>
            <p className="mb-3 font-mono text-xs font-medium uppercase tracking-widest">
              ✦ Lo más nuevo
            </p>
            <h2 className="text-3xl font-bold tracking-tight sm:text-4xl md:text-5xl">
              Elegí por{" "}
              <em className="font-serif font-normal italic text-frambuesa">
                {vista === "color" ? "color" : "ambiente"}
              </em>
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div
              role="group"
              aria-label="Ordenar el catálogo"
              className="inline-flex rounded-full border border-ink/25 p-1"
            >
              {VISTAS.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  aria-pressed={vista === v.id}
                  onClick={() => setVista(v.id)}
                  className={cn(
                    "rounded-full px-4 py-2 font-mono text-xs font-medium uppercase tracking-widest transition-colors",
                    vista === v.id ? "bg-ink text-cream" : "hover:bg-ink/10",
                  )}
                >
                  {v.label}
                </button>
              ))}
            </div>
            <Button variant="secondary" to="/tienda">
              Ver con filtros
            </Button>
          </div>
        </div>

        {isLoading ? (
          <p
            className="animate-pulse py-20 text-center font-mono text-sm uppercase tracking-widest"
            role="status"
          >
            ✦ Cargando el catálogo…
          </p>
        ) : (
          <div className="flex flex-col gap-14 md:gap-20">
            {grupos.map((grupo) => (
              <ProductShelf
                key={`${vista}-${grupo.id}`}
                grupo={grupo}
                nota={`${grupo.productos.length} ${grupo.productos.length === 1 ? "producto" : "productos"}`}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
