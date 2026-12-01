import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import AdminDrawer from "../../components/admin/AdminDrawer";
import AdminTable from "../../components/admin/AdminTable";
import ConfirmDialog from "../../components/admin/ConfirmDialog";
import PageHeading from "../../components/admin/PageHeading";
import PriceCell from "../../components/admin/PriceCell";
import ProductForm from "../../components/admin/ProductForm";
import QueryError from "../../components/admin/QueryError";
import { ToggleSwitch } from "../../components/admin/Toggle";
import Button from "../../components/Button";
import {
  draftFromProduct,
  emptyDraft,
  useAdminProducts,
  useDeleteProduct,
  useQuickUpdateProduct,
  useReorderProducts,
  useSaveProduct,
} from "../../hooks/useAdminProducts";
import { useStoreSettings } from "../../hooks/useStoreSettings";
import { errorMessage } from "../../lib/admin";
import { cn } from "../../lib/cn";
import { COLOR_HEX } from "../../lib/colors";
import type { AdminProduct, ProductDraft } from "../../types/admin";
import type { Category } from "../../types/product";

type Filtro = "todos" | Category;
type SortKey = "name" | "price" | "stock";
type Sort = { key: SortKey; dir: "asc" | "desc" };

/** true si algo de este producto está en o debajo del umbral de poco stock,
 *  ya sea el stock del producto entero o el de alguna de sus variantes. */
function isLowStock(product: AdminProduct, threshold: number): boolean {
  if (product.variants?.length) {
    return product.variants.some(
      (variant) => variant.stock !== null && variant.stock <= threshold,
    );
  }
  return product.stock !== null && product.stock <= threshold;
}

/** Total de stock para ordenar: sin control se manda al final, sea cual sea
 *  la dirección — no hay un número real con el que compararlo. */
function stockSortValue(product: AdminProduct): number | null {
  if (product.variants?.length) {
    const controlado = product.variants.every((v) => v.stock !== null);
    if (!controlado) return null;
    return product.variants.reduce((sum, v) => sum + (v.stock ?? 0), 0);
  }
  return product.stock;
}

/** Stock del listado, de solo lectura: el número se mueve desde
 *  Distribución —producción o ajuste, y queda anotado—, no se pisa acá. La
 *  celda linkea para allá. Con variantes se muestra el total. */
function ProductStockCell({ product }: { product: AdminProduct }) {
  if (product.variants?.length) {
    const controlado = product.variants.every(
      (variant) => variant.stock !== null,
    );
    const total = product.variants.reduce(
      (sum, variant) => sum + (variant.stock ?? 0),
      0,
    );
    return (
      <span className="font-mono text-xs text-ink/65">
        {controlado ? total : <span className="text-ink/65">Sin control</span>}
        <span className="ml-1 text-[11px] text-ink/65">
          ({product.variants.length} var.)
        </span>
      </span>
    );
  }

  if (product.stock === null) {
    return <span className="font-mono text-xs text-ink/65">Sin control</span>;
  }

  return (
    <Link
      to="/admin/distribucion"
      title="Se mueve desde Centro de distribución"
      aria-label={`Stock de ${product.name}: ${product.stock}. Se mueve desde Centro de distribución`}
      className="font-mono text-xs tabular-nums underline decoration-ink/25 decoration-dotted underline-offset-4 transition-colors hover:decoration-ink"
    >
      {product.stock}
    </Link>
  );
}

/** Categoría editable en línea: cambia y guarda al toque, sin abrir la ficha. */
function ProductCategoryCell({ product }: { product: AdminProduct }) {
  const quickUpdate = useQuickUpdateProduct();

  return (
    <select
      aria-label={`Categoría de ${product.name}`}
      value={product.category}
      onChange={(event) =>
        quickUpdate.mutate({
          id: product.id,
          patch: { category: event.target.value as Category },
        })
      }
      className={cn(
        "rounded-lg border bg-transparent py-1 pl-1.5 pr-1 font-mono text-[11px] uppercase tracking-widest text-ink/65 focus:border-ink focus:outline-none",
        quickUpdate.isPending ? "border-celeste" : "border-transparent hover:border-ink/20",
      )}
    >
      <option value="almohadones">Almohadones</option>
      <option value="individuales">Individuales</option>
      <option value="manteles">Manteles</option>
      <option value="lamparas">Lámparas</option>
      <option value="pliego">Pliego</option>
    </select>
  );
}

/** Precio editable en línea: el caso más frecuente es ajustar un número, no
 *  abrir la ficha completa. Mismo patrón que ProductStockCell. */
function ProductPriceCell({ product }: { product: AdminProduct }) {
  const quickUpdate = useQuickUpdateProduct();

  return (
    <PriceCell
      value={product.price}
      ariaLabel={`Precio de ${product.name}`}
      pending={quickUpdate.isPending}
      onCommit={(price) => quickUpdate.mutate({ id: product.id, patch: { price } })}
    />
  );
}

export default function AdminProductos() {
  const products = useAdminProducts();
  const saveProduct = useSaveProduct();
  const deleteProduct = useDeleteProduct();
  const quickUpdate = useQuickUpdateProduct();
  const reorder = useReorderProducts();
  const { data: settings } = useStoreSettings();

  const [busqueda, setBusqueda] = useState("");
  const [filtro, setFiltro] = useState<Filtro>("todos");
  const [soloBajoStock, setSoloBajoStock] = useState(false);
  const [sort, setSort] = useState<Sort | null>(null);
  const [draft, setDraft] = useState<ProductDraft | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [productToDelete, setProductToDelete] = useState<AdminProduct | null>(null);

  const lowStock = settings?.distribucion.lowStockThreshold ?? 3;

  const toggleSort = (key: string) => {
    setSort((current) => {
      if (current?.key !== key) return { key: key as SortKey, dir: "asc" };
      if (current.dir === "asc") return { key: current.key, dir: "desc" };
      return null;
    });
  };

  const visibles = useMemo(() => {
    const term = busqueda.trim().toLowerCase();
    const filtradas = (products.data ?? []).filter((product) => {
      if (filtro !== "todos" && product.category !== filtro) return false;
      if (soloBajoStock && !isLowStock(product, lowStock)) return false;
      if (!term) return true;
      return (
        product.name.toLowerCase().includes(term) ||
        product.slug.includes(term) ||
        (product.sku ?? "").toLowerCase().includes(term)
      );
    });

    if (!sort) return filtradas;
    const dir = sort.dir === "asc" ? 1 : -1;
    return [...filtradas].sort((a, b) => {
      if (sort.key === "name") return a.name.localeCompare(b.name) * dir;
      if (sort.key === "price") return (a.price - b.price) * dir;
      const stockA = stockSortValue(a);
      const stockB = stockSortValue(b);
      if (stockA === null && stockB === null) return 0;
      if (stockA === null) return 1;
      if (stockB === null) return -1;
      return (stockA - stockB) * dir;
    });
  }, [products.data, busqueda, filtro, soloBajoStock, lowStock, sort]);

  const bajoStockCount = useMemo(
    () => (products.data ?? []).filter((product) => isLowStock(product, lowStock)).length,
    [products.data, lowStock],
  );

  /** Cambia de lugar un producto con el de al lado en la lista que se ve.
   *  Con un filtro puesto, "al lado" es el vecino visible: el cambio se hace
   *  igual sobre el catálogo entero, así que el resto no se mueve. */
  const mover = (product: AdminProduct, paso: -1 | 1) => {
    const vecino = visibles[visibles.indexOf(product) + paso];
    if (!vecino) return;
    const ids = (products.data ?? []).map((p) => p.id);
    const a = ids.indexOf(product.id);
    const b = ids.indexOf(vecino.id);
    [ids[a], ids[b]] = [ids[b], ids[a]];
    reorder.mutate(ids);
  };

  // Las flechas solo tienen sentido sobre el orden de la tienda: con la
  // tabla ordenada por nombre, precio o stock, "arriba" sería otra cosa.
  const puedeOrdenar = sort === null;

  const guardar = async () => {
    if (!draft) return;
    setFormError(null);

    if (!draft.name.trim()) {
      setFormError("Falta el nombre del producto");
      return;
    }
    if (!draft.slug.trim()) {
      setFormError("Falta el slug (la URL del producto)");
      return;
    }
    if (draft.price <= 0) {
      setFormError("El precio tiene que ser mayor a cero");
      return;
    }

    try {
      await saveProduct.mutateAsync(draft);
      setDraft(null);
    } catch (error) {
      setFormError(
        errorMessage(error, "No se pudo guardar"),
      );
    }
  };

  const confirmarBorrado = async () => {
    if (!productToDelete) return;
    await deleteProduct.mutateAsync(productToDelete.id);
    setProductToDelete(null);
  };

  const duplicar = (product: AdminProduct) => {
    setFormError(null);
    setDraft({
      ...draftFromProduct(product),
      id: null,
      name: `${product.name} (copia)`,
      slug: `${product.slug}-copia`,
      sku: "",
      inStock: false,
    });
  };

  if (products.error) {
    return (
      <>
        <PageHeading title="Productos" />
        <QueryError error={products.error} what="el catálogo" />
      </>
    );
  }

  return (
    <>
      <PageHeading
        title={
          <>
            Productos{" "}
            <em className="font-serif font-normal italic text-pink-ink">
              del catálogo
            </em>
          </>
        }
        description="Precios, stock y fichas. Lo que guardás acá es lo que ve la tienda, y en el mismo orden: las flechas suben o bajan cada producto."
      >
        <Button
          className="px-6 py-3"
          onClick={() => {
            setFormError(null);
            setDraft(emptyDraft());
          }}
        >
          + Nuevo producto
        </Button>
      </PageHeading>

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:flex-wrap">
        <div className="relative w-full sm:max-w-xs">
          <input
            type="search"
            value={busqueda}
            onChange={(event) => setBusqueda(event.target.value)}
            placeholder="Buscar por nombre, slug o SKU"
            aria-label="Buscar productos"
            className="w-full rounded-full border border-ink/20 bg-white px-5 py-2.5 pr-9 font-mono text-xs focus:border-ink focus:outline-none"
          />
          {busqueda && (
            <button
              type="button"
              aria-label="Limpiar búsqueda"
              onClick={() => setBusqueda("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-ink/65 transition-colors hover:text-ink"
            >
              ✕
            </button>
          )}
        </div>

        <div
          role="group"
          aria-label="Filtrar por categoría"
          className="flex gap-1 rounded-full bg-white p-1"
        >
          {(
            [
              ["todos", "Todos"],
              ["almohadones", "Almohadones"],
              ["individuales", "Individuales"],
              ["manteles", "Manteles"],
              ["lamparas", "Lámparas"],
              ["pliego", "Pliego"],
            ] as [Filtro, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={filtro === id}
              onClick={() => setFiltro(id)}
              className={cn(
                "rounded-full px-3.5 py-1.5 font-mono text-[11px] font-medium uppercase tracking-widest transition-colors",
                filtro === id ? "bg-ink text-cream" : "text-ink/65 hover:text-ink",
              )}
            >
              {label}
            </button>
          ))}
        </div>

        <button
          type="button"
          aria-pressed={soloBajoStock}
          onClick={() => setSoloBajoStock((v) => !v)}
          title="Solo productos en o por debajo del umbral de poco stock"
          className={cn(
            "rounded-full px-3.5 py-1.5 font-mono text-[11px] font-medium uppercase tracking-widest transition-colors",
            soloBajoStock ? "bg-orange text-cream" : "bg-white text-ink/65 hover:text-ink",
          )}
        >
          Bajo stock {bajoStockCount > 0 && `(${bajoStockCount})`}
        </button>

        <p className="font-mono text-[11px] uppercase tracking-widest text-ink/65 sm:ml-auto">
          {visibles.length} {visibles.length === 1 ? "producto" : "productos"}
        </p>
      </div>

      <AdminTable
        columns={[
          { label: "Orden" },
          { label: "Producto", sortKey: "name" },
          { label: "Categoría", hideOnMobile: true },
          { label: "Precio", align: "right", sortKey: "price" },
          { label: "Stock", align: "right", sortKey: "stock" },
          { label: "A la venta", align: "center" },
          { label: "", align: "right" },
        ]}
        sort={sort}
        onSortChange={toggleSort}
        isLoading={products.isLoading}
        isEmpty={visibles.length === 0}
        empty={
          busqueda || filtro !== "todos" || soloBajoStock
            ? "Ningún producto coincide con esa búsqueda."
            : "El catálogo está vacío. Cargá el primer producto."
        }
      >
        {visibles.map((product, index) => (
          <tr
            key={product.id}
            className="border-b border-ink/[0.06] transition-colors last:border-0 hover:bg-ink/[0.02]"
          >
            <td className="w-0 px-2 py-3 sm:px-4">
              <div
                className={cn("flex flex-col items-center", !puedeOrdenar && "invisible")}
              >
                {(
                  [
                    [-1, "↑", "Subir", index === 0],
                    [1, "↓", "Bajar", index === visibles.length - 1],
                  ] as const
                ).map(([paso, flecha, accion, tope]) => (
                  <button
                    key={paso}
                    type="button"
                    disabled={tope || reorder.isPending}
                    onClick={() => mover(product, paso)}
                    aria-label={`${accion} ${product.name} en el orden de la tienda`}
                    title={`${accion} en el orden de la tienda`}
                    className="flex h-6 w-7 items-center justify-center rounded-md font-mono text-sm text-ink/65 transition-colors hover:bg-ink/[0.06] hover:text-ink disabled:pointer-events-none disabled:opacity-25"
                  >
                    {flecha}
                  </button>
                ))}
              </div>
            </td>

            <td className="px-4 py-3">
              <div className="flex items-center gap-3">
                <div
                  className="h-11 w-11 shrink-0 overflow-hidden rounded-lg"
                  style={{
                    backgroundColor:
                      COLOR_HEX[product.images[0]?.background ?? "cream"],
                  }}
                >
                  {product.images[0]?.src && (
                    <img
                      src={product.images[0].src}
                      alt=""
                      loading="lazy"
                      className={cn(
                        "h-full w-full",
                        product.images[0].fit === "contain"
                          ? "object-contain p-1"
                          : "object-cover",
                      )}
                    />
                  )}
                </div>
                <div className="min-w-0">
                  <button
                    type="button"
                    onClick={() => {
                      setFormError(null);
                      setDraft(draftFromProduct(product));
                    }}
                    className="block max-w-[16rem] truncate text-left text-sm font-semibold hover:text-pink-ink"
                  >
                    {product.name}
                  </button>
                  <span className="font-mono text-[11px] text-ink/65">
                    {!product.visible && (
                      <span className="mr-1.5 rounded-full bg-ink px-2 py-0.5 uppercase tracking-widest text-cream">
                        Oculto
                      </span>
                    )}
                    {product.sku ? `${product.sku} · ` : ""}
                    {product.slug}
                  </span>
                </div>
              </div>
            </td>

            <td className="hidden px-4 py-3 sm:table-cell">
              <ProductCategoryCell product={product} />
            </td>

            <td className="whitespace-nowrap px-4 py-3 text-right">
              <ProductPriceCell product={product} />
            </td>

            <td className="px-4 py-3 text-right">
              <div className="flex items-center justify-end gap-2">
                <ProductStockCell product={product} />
                <span
                  title="Poco stock"
                  className={cn(
                    "w-9 font-mono text-[11px] uppercase tracking-widest text-orange-ink",
                    !isLowStock(product, lowStock) && "invisible",
                  )}
                >
                  bajo
                </span>
              </div>
            </td>

            <td className="px-4 py-3 text-center">
              <ToggleSwitch
                compact
                checked={product.inStock}
                label={`${product.name} a la venta`}
                onChange={(inStock) =>
                  quickUpdate.mutate({
                    id: product.id,
                    patch: { inStock },
                  })
                }
                className="inline-flex"
              />
            </td>

            <td className="whitespace-nowrap px-4 py-3 text-right">
              <button
                type="button"
                onClick={() => {
                  setFormError(null);
                  setDraft(draftFromProduct(product));
                }}
                className="font-mono text-[11px] uppercase tracking-widest text-ink/65 transition-colors hover:text-ink"
              >
                Editar
              </button>
              <button
                type="button"
                onClick={() => duplicar(product)}
                className="ml-3 font-mono text-[11px] uppercase tracking-widest text-ink/65 transition-colors hover:text-ink"
              >
                Duplicar
              </button>
              <button
                type="button"
                onClick={() => setProductToDelete(product)}
                className="ml-3 font-mono text-[11px] uppercase tracking-widest text-orange-ink transition-colors hover:text-ink"
              >
                Borrar
              </button>
            </td>
          </tr>
        ))}
      </AdminTable>

      <AdminDrawer
        open={draft !== null}
        onClose={() => setDraft(null)}
        wide
        title={draft?.id === null ? "Nuevo producto" : "Editar producto"}
        subtitle={
          draft?.id === null
            ? "Se publica en la tienda apenas lo guardás."
            : draft?.slug
        }
        footer={
          <div className="space-y-3">
            {formError && (
              <p role="alert" className="text-xs font-semibold text-orange-ink">
                ✕ {formError}
              </p>
            )}
            <div className="flex gap-3">
              <Button
                className="flex-1 disabled:opacity-50"
                disabled={saveProduct.isPending}
                onClick={() => void guardar()}
              >
                {saveProduct.isPending ? "Guardando…" : "Guardar ✦"}
              </Button>
              <Button variant="secondary" onClick={() => setDraft(null)}>
                Cancelar
              </Button>
            </div>
          </div>
        }
      >
        {draft && <ProductForm draft={draft} onChange={setDraft} />}
      </AdminDrawer>

      <ConfirmDialog
        open={productToDelete !== null}
        title="Borrar producto"
        description={
          productToDelete
            ? `¿Borrar "${productToDelete.name}"? Se va de la tienda. Las órdenes que ya lo incluyen no se tocan.`
            : undefined
        }
        confirmLabel="Borrar"
        destructive
        pending={deleteProduct.isPending}
        onConfirm={() => void confirmarBorrado()}
        onCancel={() => setProductToDelete(null)}
      />
    </>
  );
}
