import { lazy } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import Analytics from "./components/Analytics";
import RoutePrefetch from "./components/RoutePrefetch";
import ScrollToTop from "./components/ScrollToTop";
import StoreLayout from "./components/StoreLayout";
import AdminAuthProvider from "./components/admin/AdminAuthProvider";
import RequireAdmin from "./components/admin/RequireAdmin";
import { adminLoaders, pageLoaders } from "./lib/routes";
import Home from "./pages/Home";

// Home va en el bundle inicial: es la landing y la que más tráfico recibe,
// así que no conviene cobrarle un request extra. El resto baja on demand,
// y RoutePrefetch se adelanta cuando el visitante hace hover sobre el link.
const Tienda = lazy(pageLoaders.tienda);
const Producto = lazy(pageLoaders.producto);
const Checkout = lazy(pageLoaders.checkout);
const CheckoutExito = lazy(pageLoaders.checkoutExito);
const CheckoutError = lazy(pageLoaders.checkoutError);
// const Faq = lazy(pageLoaders.faq); — oculta, ver lib/routes.ts
const Contacto = lazy(pageLoaders.contacto);
const Pedido = lazy(pageLoaders.pedido);
// const Pliego = lazy(pageLoaders.pliego); — oculto, ver lib/routes.ts
// const PliegoPieza = lazy(pageLoaders.pliegoPieza);
const NotFound = lazy(pageLoaders.notFound);

// Panel de administración: mismo criterio, pero además nunca se precarga.
const AdminLayout = lazy(adminLoaders.layout);
const AdminInicio = lazy(adminLoaders.inicio);
const AdminEstadisticas = lazy(adminLoaders.estadisticas);
const AdminProductos = lazy(adminLoaders.productos);
const AdminPrecios = lazy(adminLoaders.precios);
const AdminVentas = lazy(adminLoaders.ventas);
const AdminClientes = lazy(adminLoaders.clientes);
const AdminDescuentos = lazy(adminLoaders.descuentos);
const AdminContenido = lazy(adminLoaders.contenido);
const AdminMarketing = lazy(adminLoaders.marketing);
const AdminInstagram = lazy(adminLoaders.instagram);
const AdminPublicidad = lazy(adminLoaders.publicidad);
const AdminPagos = lazy(adminLoaders.pagos);
const AdminEnvios = lazy(adminLoaders.envios);
const AdminDistribucion = lazy(adminLoaders.distribucion);

export default function App() {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <Analytics />
      <RoutePrefetch />
      <Routes>
        {/* ✦ Tienda */}
        <Route element={<StoreLayout />}>
          <Route path="/" element={<Home />} />
          <Route path="/tienda" element={<Tienda />} />
          <Route path="/producto/:slug" element={<Producto />} />
          <Route path="/checkout" element={<Checkout />} />
          <Route path="/checkout/exito" element={<CheckoutExito />} />
          <Route path="/checkout/error" element={<CheckoutError />} />
          {/* <Route path="/faq" element={<Faq />} /> — oculta, ver lib/routes.ts */}
          <Route path="/contacto" element={<Contacto />} />
          <Route path="/pedido" element={<Pedido />} />
          {/* <Route path="/pliego" element={<Pliego />} />
          <Route path="/pliego/:slug" element={<PliegoPieza />} /> — oculto, ver lib/routes.ts */}
          <Route path="*" element={<NotFound />} />
        </Route>

        {/* ✧ Panel privado. El guard es la UI; los datos los cuida la RLS. */}
        <Route
          path="/admin"
          element={
            <AdminAuthProvider>
              <RequireAdmin>
                <AdminLayout />
              </RequireAdmin>
            </AdminAuthProvider>
          }
        >
          <Route index element={<AdminInicio />} />
          <Route path="estadisticas" element={<AdminEstadisticas />} />
          <Route path="productos" element={<AdminProductos />} />
          <Route path="precios" element={<AdminPrecios />} />
          <Route path="ventas" element={<AdminVentas />} />
          <Route path="clientes" element={<AdminClientes />} />
          <Route path="descuentos" element={<AdminDescuentos />} />
          <Route path="contenido" element={<AdminContenido />} />
          <Route path="marketing" element={<AdminMarketing />} />
          <Route path="instagram" element={<AdminInstagram />} />
          <Route path="publicidad" element={<AdminPublicidad />} />
          <Route path="pagos" element={<AdminPagos />} />
          <Route path="envios" element={<AdminEnvios />} />
          <Route path="distribucion" element={<AdminDistribucion />} />
          {/* Cualquier otra ruta de /admin vuelve al inicio del panel */}
          <Route path="*" element={<Navigate to="/admin" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
