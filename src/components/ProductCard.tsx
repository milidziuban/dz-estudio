import { Link } from "react-router-dom";
import { rutaDeProducto } from "../data/products";
import { useStoreSettings } from "../hooks/useStoreSettings";
import { formatPrice } from "../lib/format";
import {
  comboBadge,
  DEFAULT_PROMOS,
  entraEnCombo,
  precioPorTransferencia,
} from "../lib/promos";
import { productoAgotado } from "../lib/stock";
import type { Product } from "../types/product";
import Card from "./Card";
import ProductImage from "./ProductImage";
import Tag from "./Tag";

type ProductCardProps = {
  product: Product;
};

export default function ProductCard({ product }: ProductCardProps) {
  // El badge sale de la config del panel, no de una constante: si cambia el
  // porcentaje o el mínimo, la grilla no puede seguir anunciando el viejo.
  // Es la misma query cacheada para todas las tarjetas, no una por producto.
  const { data: settings } = useStoreSettings();
  const promos = settings?.marketing.promos ?? DEFAULT_PROMOS;
  const conCombo =
    promos.combo.enabled && entraEnCombo(product.category);
  const transferencia = precioPorTransferencia(product.price, promos);

  const [primary, secondary] = product.images;
  const soldOut = productoAgotado(product);

  return (
    <Link
      to={rutaDeProducto(product)}
      className="group block rounded-2xl"
      aria-label={`${product.name} — ${formatPrice(product.price)}${
        transferencia ? `, ${formatPrice(transferencia)} por transferencia` : ""
      }`}
    >
      <Card>
        <div className="relative aspect-square overflow-hidden">
          <ProductImage
            image={primary}
            alt={product.name}
            className="absolute inset-0 transition-transform duration-500 group-hover:scale-[1.03]"
          />
          {secondary && (
            <ProductImage
              image={secondary}
              alt=""
              className="absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
            />
          )}
          {conCombo && (
            <Tag color="amarillo" className="absolute left-3 top-3 text-[10px]">
              {comboBadge(promos)}
            </Tag>
          )}
          {soldOut && (
            <span className="absolute inset-0 flex items-center justify-center bg-cream/80 font-mono text-xs font-medium uppercase tracking-widest">
              Sin stock
            </span>
          )}
        </div>
      </Card>

      <div className="flex flex-col gap-1.5 pt-4">
        <h3 className="text-base font-bold leading-snug">{product.name}</h3>
        <p className="font-mono text-sm uppercase tracking-wider text-ink/70">
          {formatPrice(product.price)}
        </p>
        {transferencia !== null && (
          <p className="font-mono text-[11px] uppercase tracking-widest text-ink/65">
            {formatPrice(transferencia)} por transferencia
          </p>
        )}
        {product.variants && (
          <p className="font-mono text-[11px] uppercase tracking-widest text-ink/65">
            {product.variants.map((v) => v.label).join(" · ")}
          </p>
        )}
      </div>
    </Link>
  );
}
