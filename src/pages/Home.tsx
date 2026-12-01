import Collections from "../components/Collections";
import Combos from "../components/Combos";
import FeaturedProducts from "../components/FeaturedProducts";
import Hero from "../components/Hero";
import Newsletter from "../components/Newsletter";
import Regalos from "../components/Regalos";
import Seo from "../components/Seo";
import Values from "../components/Values";

export default function Home() {
  return (
    <>
      <Seo path="/" />
      <Hero />
      {/* El catálogo va antes que cualquier texto de marca. Orden pedido por
          Mili el 01/12/2026: por color, después combos, después regalos */}
      <FeaturedProducts />
      <Combos />
      {/* Diciembre: regalos por presupuesto. Fuera de fecha no renderiza nada */}
      <Regalos />
      <Collections />
      {/* Pliego, oculto desde el 01/12/2026 hasta que se lance: ver lib/routes.ts */}
      <Values />
      {/* Sobre la marca: oculta por el momento a pedido */}
      <Newsletter />
    </>
  );
}
