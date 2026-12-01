import Collections from "../components/Collections";
import FeaturedProducts from "../components/FeaturedProducts";
import Hero from "../components/Hero";
import Newsletter from "../components/Newsletter";
import Seo from "../components/Seo";
import Values from "../components/Values";

export default function Home() {
  return (
    <>
      <Seo path="/" />
      <Hero />
      {/* El catálogo va antes que cualquier texto de marca */}
      <FeaturedProducts />
      <Collections />
      {/* Pliego, oculto desde el 01/12/2026 hasta que se lance: ver lib/routes.ts */}
      <Values />
      {/* Sobre la marca: oculta por el momento a pedido */}
      <Newsletter />
    </>
  );
}
