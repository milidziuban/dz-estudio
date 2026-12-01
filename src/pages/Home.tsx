import Collections from "../components/Collections";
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
      {/* Diciembre: regalos por presupuesto. Fuera de fecha no renderiza nada */}
      <Regalos />
      {/* El catálogo va antes que cualquier texto de marca */}
      <FeaturedProducts />
      <Collections />
      <Values />
      {/* Sobre la marca: oculta por el momento a pedido */}
      <Newsletter />
    </>
  );
}
