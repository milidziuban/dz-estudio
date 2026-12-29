import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { cn } from "../lib/cn";
import { esRutaPliego } from "../lib/pliego";
import { SITE } from "../lib/site";
import { ayudaWhatsappUrl } from "../lib/whatsapp";

/** Ancho del botón con el texto entero y del ícono solo, y aire mínimo hasta
 *  lo que no puede tapar. Van fijos porque el ancho real se está animando. */
const ANCHO_ENTERO_PX = 240;
const ANCHO_ICONO_PX = 48;
const AIRE_PX = 12;

/** Cuánto lugar le deja lo que está marcado con `data-despejar`. */
type Lugar = "entero" | "icono" | "nada";

/** Botón fijo de WhatsApp, abajo a la derecha, en toda la tienda.
 *
 *  En el celular es siempre el ícono solo: con el texto entero tapaba los
 *  botones del inicio y media línea de cada card de la grilla.
 *
 *  No va en el checkout —ahí ya está "¿Dudas? Cerrá el pedido por WhatsApp",
 *  que manda el pedido armado, y un segundo botón competiría con el de
 *  pagar— ni en Pliego, que tiene su propio sistema de diseño. */
export default function WhatsappFlotante() {
  const { pathname } = useLocation();
  const [lugar, setLugar] = useState<Lugar>("entero");
  const ref = useRef<HTMLAnchorElement>(null);

  // Nunca encima de lo marcado con `data-despejar`: los botones del inicio y,
  // en la ficha, el nombre del producto y "Agregar al carrito". Mientras algo
  // de eso pasa por su altura el botón se achica al ícono, y si ni así entra
  // se esconde hasta que siga de largo. El tamaño del body se mira porque la
  // ficha se dibuja recién cuando llega el catálogo.
  useEffect(() => {
    const medir = () => {
      const boton = ref.current?.getBoundingClientRect();
      if (!boton) return;
      // Se mide el contenido y no la caja: un título ocupa todo el ancho
      // aunque su última línea sea corta.
      const alLado = [...document.querySelectorAll("[data-despejar]")]
        .flatMap((marcado) => {
          const contenido = document.createRange();
          contenido.selectNodeContents(marcado);
          return [...contenido.getClientRects()];
        })
        .filter(
          (r) =>
            r.bottom + AIRE_PX > boton.top && r.top - AIRE_PX < boton.bottom,
        );
      if (alLado.length === 0) return setLugar("entero");
      const libre =
        boton.right - Math.max(...alLado.map((r) => r.right)) - AIRE_PX;
      setLugar(
        libre >= ANCHO_ENTERO_PX
          ? "entero"
          : libre >= ANCHO_ICONO_PX
            ? "icono"
            : "nada",
      );
    };
    medir();
    const obs = new ResizeObserver(medir);
    obs.observe(document.body);
    window.addEventListener("scroll", medir, { passive: true });
    window.addEventListener("resize", medir);
    // Cuando la barra de comprar aparece o se va, el botón cambia de altura con
    // una animación: se mide de nuevo al terminar.
    const el = ref.current;
    el?.addEventListener("transitionend", medir);
    return () => {
      obs.disconnect();
      window.removeEventListener("scroll", medir);
      window.removeEventListener("resize", medir);
      el?.removeEventListener("transitionend", medir);
    };
  }, [pathname]);

  if (pathname.startsWith("/checkout") || esRutaPliego(pathname)) return null;

  const enFicha = pathname.startsWith("/producto/");
  const href = ayudaWhatsappUrl(enFicha ? `${SITE.url}${pathname}` : undefined);

  return (
    <a
      ref={ref}
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="¿Te ayudo a elegir? Escribinos por WhatsApp"
      // El click lo mide Analytics.tsx, que escucha todos los links a
      // WhatsApp de la tienda (GA4 `contact`, pixel `Contact` y la base).
      className={cn(
        "fixed right-4 z-40 flex items-center rounded-full bg-ink text-cream",
        "font-mono text-[11px] font-medium uppercase tracking-widest",
        "shadow-lg shadow-ink/20 transition-[bottom,background-color] duration-300 hover:bg-ink/80",
        lugar === "nada" && "invisible",
        "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink",
        "bottom-[calc(1rem+env(safe-area-inset-bottom))] sm:right-6 md:bottom-6 md:right-8 lg:right-12",
        // En la ficha, la barra de comprar del celular ocupa el borde de abajo:
        // mientras está a la vista el botón se sube y queda arriba de ella.
        "max-md:[body:has([data-buybar=visible])_&]:bottom-[calc(5.5rem+env(safe-area-inset-bottom))]",
      )}
    >
      <span className="flex h-12 w-12 shrink-0 items-center justify-center md:h-11 md:w-11">
        <IconoWhatsapp />
      </span>
      <span
        aria-hidden="true"
        className={cn(
          "overflow-hidden whitespace-nowrap transition-[max-width,opacity,padding] duration-300 motion-reduce:transition-none",
          lugar !== "entero"
            ? "max-w-0 pr-0 opacity-0"
            : "max-w-0 pr-0 opacity-0 md:max-w-[14rem] md:pr-5 md:opacity-100",
        )}
      >
        ¿Te ayudo a elegir?
      </span>
    </a>
  );
}

function IconoWhatsapp() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-5 w-5"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z" />
    </svg>
  );
}
