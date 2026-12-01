import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import ProductCard from "../components/ProductCard";
import Seo from "../components/Seo";
import {
  CATEGORY_LABEL,
  esDeLaTienda,
  TIENDA_CATEGORIES,
} from "../data/products";
import { useProducts } from "../hooks/useProducts";
import { cn } from "../lib/cn";
import { trackFilter } from "../lib/analytics";
import {
  COLOR_HEX,
  COLOR_LABEL,
  COLOR_TEXT_HEX,
  COLOR_TOKENS,
} from "../lib/colors";
import { productoAgotado } from "../lib/stock";
import { productListJsonLd } from "../lib/structured-data";
import type { ColorToken, Product, TiendaCategory } from "../types/product";

type CategoriaActiva = TiendaCategory | "all";

const CATEGORIAS = TIENDA_CATEGORIES;

/** Cualquier valor que no sea una categoría real (o ninguno) muestra todo. */
const categoriaFromParam = (param: string | null): CategoriaActiva =>
  CATEGORIAS.find((c) => c === param) ?? "all";

/** Las mismas entradas que la navbar. La categoría vive en la URL
 *  (`?categoria=`) y no en un estado local: un link compartido abre la tienda
 *  ya filtrada y el botón "atrás" deshace el filtro. Una categoría sin
 *  productos publicados no tiene pestaña (salvo que sea la que está abierta). */
function categoryLinks(
  categorias: TiendaCategory[],
): { id: CategoriaActiva; label: string }[] {
  return [
    { id: "all", label: "Todo" },
    ...categorias.map((id) => ({ id, label: CATEGORY_LABEL[id] })),
  ];
}

/** Opciones del filtro de color, en el orden del panel. Crema no es una
 *  opción: es el fondo de casi todo el catálogo (Remolino, Tramos, las
 *  lámparas) y "crema" devolvería media tienda. Tinta se ofrece como
 *  "Blanco y negro", que es como se llaman esas rayas. El id es el que viaja
 *  en la URL (`?color=rosa`). */
type ColorFiltro = {
  id: string;
  label: string;
  /** Los colores que tiene que tener el producto (alcanza con uno). */
  tokens: ColorToken[];
  /** Los puntitos del chip, en hex. */
  muestra: string[];
};

/** Cómo se nombra un color en la tienda cuando no es como en el panel.
 *  `orange` es el naranja de la marca, pero en el catálogo marca los rojos
 *  y el bordó (Meandro, Rombo Rosa, Lámpara Roja, Rosa y Rojo): la clienta
 *  busca "rojo", y el puntito va en la variante oscura, que se parece más
 *  a esas telas que el naranja pleno. Decidido por Mili el 01/12. */
const EN_LA_TIENDA: Partial<
  Record<ColorToken, Omit<ColorFiltro, "tokens">>
> = {
  orange: { id: "rojo", label: "Rojo", muestra: [COLOR_TEXT_HEX.orange] },
  ink: {
    id: "blanco-y-negro",
    label: "Blanco y negro",
    muestra: [COLOR_HEX.ink, COLOR_HEX.cream],
  },
};

const COLOR_FILTROS: ColorFiltro[] = COLOR_TOKENS.filter(
  (t) => t !== "cream",
).map((t) => ({
  tokens: [t],
  ...(EN_LA_TIENDA[t] ?? {
    id: COLOR_LABEL[t]
      .toLowerCase()
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, ""),
    label: COLOR_LABEL[t],
    muestra: [COLOR_HEX[t]],
  }),
}));

const tieneColor = (product: Product, filtro: ColorFiltro) =>
  product.colors.some((c) => filtro.tokens.includes(c));

/** Arma el link de la tienda cambiando un solo parámetro y conservando el
 *  otro: pasar de categoría no borra el color elegido, y al revés. */
const tiendaHref = (
  categoria: CategoriaActiva,
  color: string | null,
): string => {
  const params = new URLSearchParams();
  if (categoria !== "all") params.set("categoria", categoria);
  if (color) params.set("color", color);
  const query = params.toString();
  return query ? `/tienda?${query}` : "/tienda";
};

type SortId = "destacados" | "novedades" | "precio-asc" | "precio-desc";

const SORT_OPTIONS: { id: SortId; label: string }[] = [
  { id: "destacados", label: "Destacados" },
  { id: "novedades", label: "Novedades" },
  { id: "precio-asc", label: "Precio: menor a mayor" },
  { id: "precio-desc", label: "Precio: mayor a menor" },
];

export default function Tienda() {
  const { data: products = [], isLoading, isError, refetch } = useProducts();
  const [searchParams] = useSearchParams();
  const categoria = categoriaFromParam(searchParams.get("categoria"));
  const [sort, setSort] = useState<SortId>("destacados");

  const links = useMemo(
    () =>
      categoryLinks(
        CATEGORIAS.filter(
          (c) => c === categoria || products.some((p) => p.category === c),
        ),
      ),
    [categoria, products],
  );

  // Pliego tiene su propia página: acá no aparece ni en "Todo".
  const deLaCategoria = useMemo(() => {
    const textiles = products.filter(esDeLaTienda);
    return categoria === "all"
      ? textiles
      : textiles.filter((p) => p.category === categoria);
  }, [categoria, products]);

  // Solo se ofrecen los colores que tiene al menos un producto de la
  // categoría: un chip que no devuelve nada es un callejón sin salida.
  const coloresDisponibles = useMemo(
    () =>
      COLOR_FILTROS.filter((f) => deLaCategoria.some((p) => tieneColor(p, f))),
    [deLaCategoria],
  );

  // Un `?color=` que no existe o que no tiene productos en esta categoría
  // (por ejemplo, después de cambiar de categoría) se ignora.
  const colorActivo =
    coloresDisponibles.find((f) => f.id === searchParams.get("color")) ??
    null;

  const visible = useMemo(() => {
    const filtered = colorActivo
      ? deLaCategoria.filter((p) => tieneColor(p, colorActivo))
      : deLaCategoria;

    const sorted = [...filtered];
    switch (sort) {
      case "destacados":
        // Ya viene en el orden que se arma en /admin/productos
        break;
      case "novedades":
        // El id de Tienda Nube crece con el alta: mayor id = más nuevo
        sorted.sort((a, b) => b.id - a.id);
        break;
      case "precio-asc":
        sorted.sort((a, b) => a.price - b.price);
        break;
      case "precio-desc":
        sorted.sort((a, b) => b.price - a.price);
        break;
    }
    // Lo agotado va al fondo sea cual sea el orden elegido. `sort` es estable:
    // adentro de cada grupo queda el orden de arriba.
    sorted.sort(
      (a, b) => Number(productoAgotado(a)) - Number(productoAgotado(b)),
    );
    return sorted;
  }, [deLaCategoria, colorActivo, sort]);

  return (
    <div className="px-5 py-12 sm:px-8 md:py-16 lg:px-12">
      <Seo
        title="Tienda"
        description="Almohadones e individuales estampados, hechos en Argentina. Elegí tu dupla de color."
        path="/tienda"
        jsonLd={visible.length ? productListJsonLd(visible) : undefined}
      />
      <div className="mx-auto max-w-6xl">
        <p className="mb-3 font-mono text-xs font-medium uppercase tracking-widest">
          ✦ Tienda
        </p>
        <h1 className="mb-10 text-4xl font-bold tracking-tight sm:text-5xl">
          <em className="font-serif font-normal italic text-petroleo">
            Tienda
          </em>
        </h1>

        {/* Barra superior: categoría + contador + orden */}
        <div className="mb-8 flex flex-col gap-5 md:flex-row md:items-center md:justify-between md:gap-6">
          <nav
            aria-label="Filtrar por categoría"
            className="flex flex-wrap gap-2"
          >
            {links.map((link) => {
              const selected = categoria === link.id;
              return (
                <Link
                  key={link.id}
                  to={tiendaHref(link.id, colorActivo?.id ?? null)}
                  aria-current={selected ? "page" : undefined}
                  onClick={() => {
                    if (!selected) trackFilter("categoria", link.id);
                  }}
                  className={cn(
                    "rounded-full border px-4 py-2 font-mono text-[11px] font-medium uppercase tracking-widest transition-colors",
                    selected
                      ? "border-ink bg-ink text-cream"
                      : "border-ink/25 bg-transparent text-ink hover:border-ink",
                  )}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex flex-wrap items-center justify-between gap-4 md:justify-end md:gap-6">
            <p className="font-mono text-xs uppercase tracking-widest">
              {visible.length}{" "}
              {visible.length === 1 ? "producto" : "productos"}
            </p>

            <div className="flex items-center gap-2">
              {/* En mobile el select ya dice "Novedades": la etiqueta queda
                  solo para lectores de pantalla y la fila entra en 375px */}
              <label
                htmlFor="sort"
                className="sr-only font-mono text-xs font-medium uppercase tracking-widest md:not-sr-only"
              >
                Ordenar:
              </label>
              <select
                id="sort"
                value={sort}
                onChange={(e) => {
                  setSort(e.target.value as SortId);
                  trackFilter("orden", e.target.value);
                }}
                className="rounded-lg border border-ink/25 bg-transparent px-3 py-2 font-mono text-xs uppercase tracking-wider transition-colors focus:border-ink focus:outline-none"
              >
                {SORT_OPTIONS.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Filtro por color: como la categoría, vive en la URL (`?color=`).
            Tocar el color elegido lo saca. Con un solo color disponible no
            hay nada que elegir y la fila no se muestra. */}
        {coloresDisponibles.length > 1 && (
          <nav
            aria-label="Filtrar por color"
            className="-mt-3 mb-8 flex flex-wrap items-center gap-2"
          >
            {coloresDisponibles.map((filtro) => {
              const selected = colorActivo?.id === filtro.id;
              return (
                <Link
                  key={filtro.id}
                  to={tiendaHref(categoria, selected ? null : filtro.id)}
                  aria-current={selected ? "true" : undefined}
                  aria-label={
                    selected
                      ? `${filtro.label}, filtro activo. Tocá para sacarlo`
                      : `Ver solo ${filtro.label.toLowerCase()}`
                  }
                  className={cn(
                    "inline-flex items-center gap-2 rounded-full border py-1.5 pl-2 pr-3.5 font-mono text-[11px] font-medium uppercase tracking-widest transition-colors",
                    selected
                      ? "border-ink bg-ink text-cream"
                      : "border-ink/25 bg-transparent text-ink hover:border-ink",
                  )}
                >
                  <span aria-hidden="true" className="flex">
                    {filtro.muestra.map((hex, i) => (
                      <span
                        key={hex}
                        className={cn(
                          "size-3.5 rounded-full ring-1",
                          selected ? "ring-cream/40" : "ring-ink/20",
                          i > 0 && "-ml-1.5",
                        )}
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </span>
                  {filtro.label}
                  {selected && <span aria-hidden="true">✕</span>}
                </Link>
              );
            })}
          </nav>
        )}

        {isLoading ? (
          <p
            className="animate-pulse py-20 text-center font-mono text-sm uppercase tracking-widest"
            role="status"
          >
            ✦ Cargando la tienda…
          </p>
        ) : isError ? (
          <div className="rounded-2xl bg-orange p-10 text-center text-cream">
            <p className="font-serif text-2xl italic">
              Se nos corrió un punto ✧
            </p>
            <p className="mt-2 text-sm">
              No pudimos cargar los productos. Revisá tu conexión (o que la
              base de datos exista).
            </p>
            <button
              type="button"
              onClick={() => refetch()}
              className="mt-6 rounded-full bg-cream px-6 py-2.5 font-mono text-xs font-medium uppercase tracking-widest text-ink transition-colors hover:bg-white"
            >
              Reintentar ✦
            </button>
          </div>
        ) : visible.length > 0 ? (
          <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3 lg:gap-8">
            {visible.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        ) : (
          <div className="rounded-2xl bg-lila p-10 text-center">
            <p className="font-serif text-2xl italic">Nada por acá ✧</p>
            <p className="mt-2 text-sm">
              {categoria === "all"
                ? "No hay nada publicado por ahora. Volvé en unos días."
                : `Todavía no hay ${CATEGORY_LABEL[categoria].toLowerCase()} publicados. El resto de la tienda, sí.`}
            </p>
            {categoria !== "all" && (
              <Link
                to="/tienda"
                className="mt-6 inline-block rounded-full bg-ink px-6 py-2.5 font-mono text-xs font-medium uppercase tracking-widest text-cream transition-colors hover:bg-ink/80"
              >
                Ver todo ✦
              </Link>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
