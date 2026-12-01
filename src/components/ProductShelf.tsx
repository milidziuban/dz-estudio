import type { Grupo } from "../lib/home-grupos";
import { cn } from "../lib/cn";
import ProductCard from "./ProductCard";

type ProductShelfProps = {
  grupo: Grupo;
  /** Texto chico al lado del título (ej. "7 productos") */
  nota?: string;
  className?: string;
};

/** Un estante de productos con su título. En el celular se desliza de costado
 *  (así cada grupo ocupa una sola franja); desde `lg` es una grilla. */
export default function ProductShelf({ grupo, nota, className }: ProductShelfProps) {
  const headingId = `estante-${grupo.id}`;

  return (
    <section aria-labelledby={headingId} className={className}>
      <div className="mb-5 flex items-baseline justify-between gap-4 border-b border-ink/10 pb-3">
        <h3 id={headingId} className="text-2xl font-bold tracking-tight md:text-3xl">
          {grupo.titulo}{" "}
          <em className={cn("font-serif font-normal italic", grupo.acentoClase)}>
            {grupo.acento}
          </em>
        </h3>
        {nota && (
          <p className="shrink-0 font-mono text-[11px] uppercase tracking-widest text-ink/60">
            {nota}
          </p>
        )}
      </div>

      <ul
        className={cn(
          // Celular y tablet: fila con scroll lateral y snap. El margen
          // negativo deja que las tarjetas lleguen al borde de la pantalla.
          // scroll-px: sin eso el snap pega la primera tarjeta al borde.
          "-mx-5 flex snap-x snap-mandatory scroll-px-5 gap-4 overflow-x-auto px-5 pb-2 sm:-mx-8 sm:scroll-px-8 sm:gap-5 sm:px-8",
          "[scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
          // Desktop: grilla de cuatro.
          "lg:mx-0 lg:grid lg:grid-cols-4 lg:gap-8 lg:overflow-visible lg:px-0 lg:pb-0",
        )}
      >
        {grupo.productos.map((product) => (
          <li
            key={product.id}
            className="w-[44%] shrink-0 snap-start sm:w-[30%] lg:w-auto"
          >
            <ProductCard product={product} />
          </li>
        ))}
      </ul>
    </section>
  );
}
