import { useMemo } from "react";
import { esDeLaTienda } from "../data/products";
import { useProducts } from "../hooks/useProducts";
import { gruposDeRegalo, regalosVisibles } from "../lib/home-grupos";
import ProductShelf from "./ProductShelf";

/** Regalos de diciembre, por presupuesto. Se ve sola entre `REGALOS.desde` y
 *  `REGALOS.hasta` (lib/home-grupos.ts); fuera de esas fechas no se renderiza. */
export default function Regalos() {
  const { data: products = [], isLoading } = useProducts();

  // Pliego tiene su propia página: no se ofrece como regalo de la tienda.
  const grupos = useMemo(
    () => gruposDeRegalo(products.filter(esDeLaTienda)),
    [products],
  );

  if (!regalosVisibles() || isLoading || grupos.length === 0) return null;

  return (
    <section
      id="regalos"
      aria-labelledby="regalos-titulo"
      className="scroll-mt-24 px-5 pb-16 sm:px-8 md:pb-24 lg:px-12"
    >
      <div className="mx-auto max-w-6xl">
        <div className="mb-10">
          <div>
            <p className="mb-3 font-mono text-xs font-medium uppercase tracking-widest">
              ✦ Navidad
            </p>
            <h2
              id="regalos-titulo"
              className="text-3xl font-bold tracking-tight sm:text-4xl md:text-5xl"
            >
              Regalos, por{" "}
              <em className="font-serif font-normal italic text-frambuesa">
                presupuesto
              </em>
            </h2>
          </div>
        </div>

        <div className="flex flex-col gap-14 md:gap-20">
          {grupos.map((grupo) => (
            <ProductShelf key={grupo.id} grupo={grupo} />
          ))}
        </div>
      </div>
    </section>
  );
}
