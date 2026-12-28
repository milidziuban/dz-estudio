# Contexto del proyecto

## Marca

- Nombre: DZ Estudio — `dz-estudio.com`, taller en Santa Fe Capital
- Rubro: objetos textiles maximalistas, hoy en dos líneas de producto
- Productos: almohadones (40 × 40 cm, pana estampada), individuales (packs
  de 2, 30 × 42 cm, gabardina acrílica impermeable) y, desde el 06/11/2026,
  manteles (gabardina acrílica impermeable pesada). Nada de servilletas,
  caminos de mesa ni mantas; los totes se pensaron y todavía no existen — no
  inventarlos. Desde el 27/11/2026 también lámparas impresas en 3D (Bold
  Azul y Roja) y los combos Rincón (2 almohadones + lámpara).
- **Pliego** (desde el 03/10/2026): la línea de escritorio en acero, "Pliego,
  de DZ Estudio". Es una marca dentro de la tienda, con identidad propia
  (paleta "Acero y salvia", Manrope + IBM Plex Mono, logo con la P de hombros
  redondeados) y un sistema de marca aparte. Primer producto: Soporte 24 y sus
  accesorios, todavía en prototipo. **Oculto desde el 01/12/2026: todavía no
  se lanza.** No está en la home, el menú, el footer ni el sitemap, y las
  rutas `/pliego` están comentadas (dan 404). El código sigue entero; cómo
  volver a publicarlo, en el comentario de `src/lib/routes.ts`. No volver a
  mostrarlo sin que Mili lo pida. Constantes, medidas y
  etapa del lanzamiento en `src/lib/pliego.ts`; colores `pliego-*` y fuentes
  `font-pliego*` en `tailwind.config.js`. Las reglas de diseño de DZ de este
  archivo no se aplican adentro de Pliego, y las de Pliego no salen de ahí.
- Público: adultos jóvenes (28-45) con gusto formado, dispuestos a pagar por diseño con criterio
- País: Argentina — precios en ARS. Desde el 07/11/2026 la tienda entrega de
  dos maneras: retiro gratis en el depósito de Santa Fe Capital, o **envío a
  todo el país a $15.000 fijos, $7.500 desde $50.000** de subtotal (antes de
  descuentos; no hay envío gratis). El envío real sale ~$22.000:
  lo que la clienta no paga lo pone la tienda, y por eso el precio publicado de
  cada producto lleva parte del envío repartido (30%). "Envío a coordinar" quedó
  apagado (no borrado: hay pedidos viejos con ese método). Andreani y Correo Argentino siguen cargados en el panel y
  **apagados**. Los textos de envío de la tienda salen de `store_settings`
  (`useEnvioNacional` + `lib/envio-texto.ts`): no escribir montos a mano.
- Referencia estética: Coolhouse (thisiscoolhouse.com.ar) pero apuntando más adulto, más editorial y menos "hecho con IA"
- Personalidad: elegante, maximalista controlado, con ingenio seco — no cursi, no sobreactuada

## Stack técnico

- Framework: **React + Vite + TypeScript**
- Estilos: **Tailwind CSS**
- Base de datos y auth: **Supabase**
- Pasarela de pago: **Mercado Pago** (Argentina)
- Deploy: Vercel
- Analytics: Google Analytics 4 (`VITE_GA_ID`, cargado en Vercel) y el pixel
  de Meta (escrito en `src/lib/meta-pixel.ts`). Cada evento del embudo se mide
  en los dos desde `src/lib/analytics.ts`: las pantallas llaman a una sola
  función
- Medición propia (la que lee /admin/estadisticas): `page_views` y
  `store_events` en Supabase, colgadas del mismo id de sesión. Desde el
  30/10/2026 `page_views` guarda el origen de la sesión (utm_*, app de
  Instagram/Facebook, celular o compu — `src/lib/origen.ts`) y `store_events`
  guarda fichas vistas, filtros, clicks a WhatsApp/Instagram, scroll, cada
  paso del checkout, pedido confirmado y errores. Los clicks y el scroll los
  escucha `components/Analytics.tsx` para toda la tienda: un link nuevo a
  WhatsApp queda medido sin tocar nada. Solo se mide en www.dz-estudio.com —
  las previews de Vercel escriben en la misma base— salvo con `?medir=1`.
  Sumar un tipo de evento es una migración (`store_events_kind_check`)

## Sistema de diseño

### Paleta (variables CSS)

```css
--ink: #1A1A1A;      /* texto, bordes */
--cream: #F3EFE4;    /* fondo base papel */
--pink: #F26D9E;
--orange: #F26430;
--celeste: #8FC5E8;
--verde: #7CB562;
--lila: #B8A4E3;
--petroleo: #2F5D62;
--amarillo: #F4C542;
--rojo: #D3202B;      /* el del logo */
--rosa: #F59BC1;      /* el del logo */
```

**Acentos de la tienda (desde el 28/12/2026):** los dos del logo. `rojo` para
la marquesina y la palabra en itálica de los titulares; `rosa` (con texto ink)
para pills de promo, avisos y bloques. Los botones siguen en ink. Amarillo
queda para estados pendientes, y el panel sigue con los colores de antes.

Reglas: cada sección/colección usa una **dupla bicolor** (rosa+naranja, celeste+verde, lila+petróleo, amarillo+tinta). Nunca más de 2 colores vibrantes en la misma pieza. Base siempre cream + ink.

**Color como texto:** los colores plenos no llegan al contraste AA sobre cream
ni blanco (rosa 2.45:1, naranja 2.75:1). Cuando un color de marca hace de
texto —el `em` de un titular, un error, un link, una etiqueta chica— va la
variante oscura `text-pink-ink`, `text-orange-ink`, `text-verde-ink`,
`text-lila-ink` o `text-celeste-ink` (`#A94C6F`, `#AB4622`, `#517640`,
`#755AAF`, `#337099`, definidas en `globals.css` con sus ratios). El color
pleno queda para fondos, bloques, badges y pills, y para texto sobre ink.
Sobre un bloque de color (la card celeste del newsletter) el texto va en ink.

### Tipografía (Google Fonts)

- **Lato** (400, 700, 900) — sans-serif para todo el contenido
- **Instrument Serif** (regular + italic) — serif italic para acentos y frases destacadas
- **DM Mono** (400, 500) — mono para etiquetas, precios, botones y badges (uppercase + tracking)

Regla de titular: sans bold + **una palabra clave en Instrument Serif italic en color contraste**.
Ejemplo: `Maximalismo, <em>editado</em>` donde `<em>` va en Instrument Serif italic + rojo (`text-rojo`) o petróleo.

### Elementos gráficos signature

1. **Marquesina superior fija** — franja roja con texto DM Mono deslizándose horizontalmente. Separadores `✦` en rosa.
2. **Logo** (Firulete, desde el 28/12/2026): `/logo-dz-estudio.svg` (rojo) en navbar y remito, `/logo-dz-estudio-crema.svg` en footer y panel, `/favicon-dz.svg` como ícono de pestaña en modo claro y oscuro.
3. El borde festoneado (`ScallopBorder.tsx`) y el damero quedan disponibles pero NO se usan en la UI — el estilo actual es limpio y flat.
4. El sello circular de edición limitada se descartó el 09/09/2026: no va a usarse, y el componente se borró. No volver a proponerlo.

### Componentes UI (estética limpia, referencia: rhodeskin.com / mosquiano.com)

- **Sin sombras duras y sin bordes gruesos.** Nada de box-shadows `4px 4px 0` ni bordes 2/2.5px ink. Superficies flat.
- **Botones primarios**: pill (rounded-full), fondo `ink`, texto `cream`, DM Mono 12px uppercase tracking-widest, sin borde ni sombra. Hover: `bg-ink/80`.
- **Botones secundarios**: pill transparente con borde 1px ink; hover invierte (fondo ink, texto cream).
- **Cards**: `rounded-2xl bg-white`, sin borde ni sombra, sobre el fondo cream.
- **Inputs**: borde 1px `ink/25`, radius 8px, fondo transparente; focus: borde ink (sin outline grueso).
- **Tags/badges**: pill con color de fondo pleno, sin borde, DM Mono uppercase 11px.
- **Divisores**: 1px `ink/10`–`ink/15`.
- **Drawers**: sin borde; separación con `shadow-2xl` suave.
- **Estilo general**: minimalismo cálido — mucho aire, tipografía como protagonista, color de marca en bloques planos.

## Tono de voz

**Sí (registro adulto, ingenio seco, concreto):**
- "Dos colores. Nunca cinco."
- "Los objetos lindos se usan. No se guardan esperando la ocasión."
- "Edición limitada. Cuando se van, se van."
- Frases que describen algo específico y real del producto o del proceso (un material, una regla de diseño, un detalle de uso), no eslóganes genéricos ni comparaciones forzadas con redes sociales.

**No:**
- Emojis faciales (usar solo símbolos ✦ ✧ ✿)
- Ganchos tipo "la mesa dice más de vos que tu Instagram" o "para quien no le teme a X" — fórmulas gastadas de copy genérico
- Personificar el objeto ("el almohadón que saluda", "no pide permiso") como recurso repetido en cada pieza
- "Amiga corré" / "es un LOOK" / "está IN"
- Formalismos: "adquiera nuestros exclusivos productos"
- CAPS agresivos y triples signos de exclamación
- Repetir el mismo slogan-eje en múltiples páginas (hero, footer, about) — variar la formulación aunque la idea de fondo sea la misma

## Estructura de páginas

1. **Home** — marquesina, hero grande, colecciones, novedades, valores, sobre la marca corto, newsletter, footer
2. **Tienda** — grid de productos con filtros (categoría, colección, color, precio)
3. **Producto** — galería + info + agregar al carrito + productos relacionados
4. **Carrito** — slide-over lateral con items, subtotal, ir al checkout
5. **Checkout** — formulario en pasos: contacto → envío → pago (MP + transferencia)
6. **Contacto** — form + Instagram + WhatsApp + email
7. **Pedido** — seguimiento de una orden por número y mail
8. **Pliego** (`/pliego`, oculta desde el 01/12/2026) — página de la línea de escritorio, sin marquesina:
   portada, la base (Soporte 24), accesorios (con la tarjeta del Sistema
   completo), armador 3D y preguntas. Las medidas están solo
   en la ficha de cada pieza. Cada pieza tiene su ficha en `/pliego/<slug>`
   (`PliegoPieza.tsx`), con el diseño de Pliego; el contenido está en
   `lib/pliego.ts` (`PIEZAS`) y el precio y el stock salen del producto del
   panel con el mismo slug. Mientras `PLIEGO_ETAPA` sea `"espera"`, o la
   pieza no esté cargada, el botón es la lista de espera (tabla
   `newsletter_subscribers`, `source: "pliego"`)

Dos que no están en la navegación y no hay que dar por existentes:

- **Sobre nosotros** se borró el 08/09/2026 —contaba una historia que no es la
  de Mili— y hay que escribirla de cero antes de volver a linkearla.
- **FAQ** está oculta desde el 08/09/2026: el archivo sigue en `src/pages`,
  pero la ruta está comentada en `App.tsx` y en `lib/routes.ts` hasta que el
  texto se revise. Ojo: todavía explica el envío "a coordinar", que ya no
  existe; antes de volver a publicarla hay que pasarla al envío fijo.

## Panel de administración (`/admin`)

Privado, fuera de la navegación de la tienda y con `noindex`. El acceso es
Supabase Auth + whitelist en la tabla `admins`; lo que protege los datos son las
policies de RLS que pasan por `public.is_admin()`, no el guard del front.

Secciones, en el orden del sidebar: Inicio (KPIs, gráficos, top productos,
últimas ventas) y Estadísticas (tráfico propio y conversión); Ventas y
Clientes; Productos, Precios y Centro de distribución (depósitos y stock);
Descuentos, Contenido y redes, Instagram (informe con fecha), Publicidad (los anuncios de Meta, solo
lectura) y Marketing; Métodos de pago y Métodos de
envío.

- Layout propio (sidebar `ink`, contenido sobre `cream`), fuera de `StoreLayout`.
- Cada pantalla en su chunk lazy y **nunca** se precarga.
- La configuración editable vive en `store_settings` (una fila jsonb por
  sección) y la lee la tienda con `useStoreSettings`, siempre con fallback a las
  constantes del código.
- Puesta en marcha y qué está conectado de verdad: `PANEL-ADMIN.md`.

## Catálogo real

Productos en tres categorías. **La fuente de verdad es la tabla `products`
de Supabase**, que es la que edita el panel; `src/data/products.ts` es un
espejo que todavía usa la home (ver T1 en el backlog). Los precios de acá son
los del 07/11/2026 —costo de materiales × 1,8 (margen 80%) ÷ 0,7 (el 30%
que ayuda a pagar el envío), redondeado hacia arriba a $100, salvo los
individuales, que Mili dejó en el precio anterior (÷ 0,56)— y cambian sin
avisar: si importan, consultarlos. Margen y porcentaje de envío se editan en
/admin/precios.

Almohadones — 40 × 40 cm, pana estampada, 350 g, $23.500:

1. Almohadón Rombo Rosa — `almohadones-rombo-rosa` — rosa/naranja
2. Almohadón Rombo Celeste — `almohadones-rombo-celeste` — celeste
3. Almohadón Rayas Blanco y Negro — `almohadones-rayas-blanco-y-negro` — tinta/cream

Individuales — pack x2, 30 × 42 cm cada uno, gabardina acrílica impermeable, 400 g:

4. Individuales Reversibles Rosa — `individuales-reversibles-rosa` — rosa/celeste — $11.600
5. Individuales Reversibles Celeste — `individuales-reversibles-celeste` — celeste/naranja — $11.600
6. Individuales Rayas Blanco y Negro — `individuales-simple-pack-x2` — tinta/cream — $8.700
7. Individuales Rayas Celeste y Verde — `individuales-celeste-y-verde` — celeste/verde — $8.700
   (cargado el 12/10/2026 sin stock ni foto)

Manteles (categoría `manteles`, desde el 06/11/2026; sin promo de combo y sin
tarjeta en la home hasta que tenga foto de portada en `CATEGORY_INTRO`):

7. Mantel Rayas Rosa y Rojo · Mediano · 130 × 180 cm — `mantel-rayas-rosa-y-rojo-mediano` — $70.700, pieza única

**Un producto sin fotos no se publica**: `useProducts` lo filtra, y con él la
pestaña de su categoría en /tienda y el link de la navbar. Se carga desde el
panel, se le suben fotos y recién ahí aparece.

**Productos ocultos** (desde el 27/11/2026): la columna `visible` de
`products` en `false` deja el producto cargado pero fuera de la tienda. Lo
hace RLS (`visible or is_admin()`), no el front: la tienda no lo trae ni por
link, y la cuenta admin logueada lo ve igual, con la marca "Oculto · solo lo
ves vos". Se prende desde la ficha del panel ("Visible en la tienda").

Lámparas (categoría `lamparas`, desde el 27/11/2026, sin promo de combo ni
tarjeta en la home). Sus productos arrancan ocultos hasta tener precio,
medidas y material.

Cuidados, iguales en todos: lavar con agua fría, a ciclo suave o a mano, no
secar al sol.

**Promos vigentes** (`src/lib/promos.ts`, editables desde /admin/precios): 10%
pagando por transferencia, y 10% llevando 2 almohadones o 2 packs de
individuales —se cuentan por categoría y por separado, uno de cada uno no
alcanza—. Hasta 6 cuotas con tarjeta por Cuotas Simples, **con** interés: hoy
no hay cuotas sin interés y ningún texto puede prometerlas. Los cupones con
código (`/admin/descuentos`) se canjean en el resumen del checkout y no se
suman a las promos: se aplica el descuento mayor.

## Info de contacto

Todo esto vive en `src/lib/site.ts`, que es de donde lo lee el sitio.

- Email: milagrosdziuban@hotmail.com
- Instagram: [@dzestudio_](https://instagram.com/dzestudio_)
- WhatsApp: 342 529 9662
- Retiro: Tacuarí 7618, Guadalupe, Santa Fe Capital — lunes a viernes de 9 a 20
- Envíos: retiro gratis en el depósito, o envío a todo el país a $15.000
  fijos, $7.500 desde $50.000. Andreani y Correo Argentino, apagados
- Pagos: Mercado Pago (tarjetas + efectivo) y transferencia bancaria

## Convenciones de código

- Componentes en `src/components/` con PascalCase
- Páginas en `src/pages/`
- Hooks custom en `src/hooks/` con prefijo `use`
- Utils en `src/lib/`
- Tipos TypeScript en `src/types/`
- Variables CSS en `src/styles/globals.css`
- Nombres de archivos: PascalCase para componentes, kebab-case para todo lo demás
- Un componente por archivo
- Usar `cn()` helper (clsx + tailwind-merge) para clases condicionales

## Prioridades

1. Diseño respetando el sistema al 100%
2. Responsive perfecto mobile-first
3. Performance: lazy loading de imágenes, code-splitting por página
4. Accesibilidad básica: contraste AA, focus visible, aria-labels en botones de ícono
5. SEO básico: meta tags dinámicos por página con react-helmet-async
