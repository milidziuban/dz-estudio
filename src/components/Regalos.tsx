import { useMemo } from "react";
import { useProducts } from "../hooks/useProducts";
import { useStoreSettings } from "../hooks/useStoreSettings";
import {
  fechaLarga,
  gruposDeRegalo,
  REGALOS,
  regalosVisibles,
} from "../lib/home-grupos";
import { comboLabel, DEFAULT_PROMOS } from "../lib/promos";
import { SITE } from "../lib/site";
import ProductShelf from "./ProductShelf";

/** "miércoles 16 de diciembre" → "Miércoles 16 de diciembre" */
function capitalizar(texto: string): string {
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

/** Regalos de diciembre, por presupuesto. Se ve sola entre `REGALOS.desde` y
 *  `REGALOS.hasta` (lib/home-grupos.ts); fuera de esas fechas no se renderiza. */
export default function Regalos() {
  const { data: products = [], isLoading } = useProducts();
  const { data: settings } = useStoreSettings();
  const promos = settings?.marketing.promos ?? DEFAULT_PROMOS;

  const grupos = useMemo(() => gruposDeRegalo(products), [products]);

  if (!regalosVisibles() || isLoading || grupos.length === 0) return null;

  return (
    <section
      id="regalos"
      aria-labelledby="regalos-titulo"
      className="scroll-mt-24 px-5 pb-16 sm:px-8 md:pb-24 lg:px-12"
    >
      <div className="mx-auto max-w-6xl">
        <div className="mb-10 grid gap-8 md:grid-cols-[1fr_auto] md:items-end">
          <div>
            <p className="mb-3 font-mono text-xs font-medium uppercase tracking-widest">
              ✦ Navidad
            </p>
            <h2
              id="regalos-titulo"
              className="text-3xl font-bold tracking-tight sm:text-4xl md:text-5xl"
            >
              Regalos, por{" "}
              <em className="font-serif font-normal italic text-pink-ink">
                presupuesto
              </em>
            </h2>
            {promos.combo.enabled && (
              <p className="mt-4 max-w-md text-sm leading-relaxed">
                Para regalar de a dos: {comboLabel(promos)}.
              </p>
            )}
          </div>

          {/* Fechas límite: lo que más pesa en diciembre, a la vista */}
          <div className="rounded-2xl bg-white p-5 md:min-w-[26rem]">
            <p className="mb-3 text-sm">
              Para tenerlo antes de Navidad, pedí hasta:
            </p>
            <dl className="grid gap-3 sm:grid-cols-2">
              <div>
                <dt className="font-mono text-[11px] uppercase tracking-widest text-ink/60">
                  Envío a todo el país
                </dt>
                <dd className="mt-1 text-sm font-bold">
                  {capitalizar(fechaLarga(REGALOS.limiteEnvio))}
                </dd>
              </div>
              <div>
                <dt className="font-mono text-[11px] uppercase tracking-widest text-ink/60">
                  Retiro en Guadalupe
                </dt>
                <dd className="mt-1 text-sm font-bold">
                  {capitalizar(fechaLarga(REGALOS.limiteRetiro))}
                </dd>
                <dd className="mt-0.5 text-xs text-ink/70">
                  {SITE.retiro.horario}
                </dd>
              </div>
            </dl>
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
