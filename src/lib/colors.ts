import type { ColorToken } from "../types/product";

export const COLOR_HEX: Record<ColorToken, string> = {
  pink: "#F26D9E",
  orange: "#F26430",
  celeste: "#8FC5E8",
  verde: "#7CB562",
  lila: "#B8A4E3",
  petroleo: "#2F5D62",
  amarillo: "#F4C542",
  ink: "#1A1A1A",
  cream: "#F3EFE4",
};

/** El mismo color, pero legible como texto sobre cream o blanco (la regla y
 *  los ratios están en globals.css). Amarillo y cream no tienen versión de
 *  texto: van en ink. */
export const COLOR_TEXT_HEX: Record<ColorToken, string> = {
  pink: "#A94C6F",
  orange: "#AB4622",
  celeste: "#337099",
  verde: "#517640",
  lila: "#755AAF",
  petroleo: "#2F5D62",
  amarillo: "#1A1A1A",
  ink: "#1A1A1A",
  cream: "#1A1A1A",
};

/** Orden en el que se ofrecen los colores en el panel. */
export const COLOR_TOKENS: ColorToken[] = [
  "pink",
  "orange",
  "celeste",
  "verde",
  "lila",
  "petroleo",
  "amarillo",
  "ink",
  "cream",
];

/** El nombre del color de la marca (el del sistema de diseño). Para nombrar
 *  el color de un producto —en la tienda o en el panel— va COLOR_TIENDA. */
export const COLOR_LABEL: Record<ColorToken, string> = {
  pink: "Rosa",
  orange: "Naranja",
  celeste: "Celeste",
  verde: "Verde",
  lila: "Lila",
  petroleo: "Petróleo",
  amarillo: "Amarillo",
  ink: "Tinta",
  cream: "Crema",
};

/** Cómo se ve y se llama cada color de producto en la tienda. El panel usa
 *  lo mismo, así lo que se marca en la ficha es lo que la clienta filtra. */
export type ColorTienda = {
  /** El que viaja en la URL del filtro (`?color=rosa`). */
  id: string;
  label: string;
  /** Los puntitos del chip, en hex. */
  muestra: string[];
  /** Si se ofrece en el filtro de la tienda. */
  filtra: boolean;
};

const sinAcentos = (texto: string) =>
  texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");

/** Donde la tienda no nombra el color como el sistema de diseño.
 *  `orange` es el naranja de la marca, pero en el catálogo marca los rojos
 *  y el bordó (Meandro, Rombo Rosa, Lámpara Roja, Rosa y Rojo): la clienta
 *  busca "rojo", y el puntito va en la variante oscura, que se parece más
 *  a esas telas que el naranja pleno. Decidido por Mili el 01/12. Tinta se
 *  ofrece como "Blanco y negro", que es como se llaman esas rayas. Crema no
 *  se filtra: es el fondo de casi todo el catálogo (Remolino, Tramos, las
 *  lámparas) y "crema" devolvería media tienda. */
const DISTINTO_EN_LA_TIENDA: Partial<Record<ColorToken, Partial<ColorTienda>>> =
  {
    orange: { id: "rojo", label: "Rojo", muestra: [COLOR_TEXT_HEX.orange] },
    ink: {
      id: "blanco-y-negro",
      label: "Blanco y negro",
      muestra: [COLOR_HEX.ink, COLOR_HEX.cream],
    },
    cream: { filtra: false },
  };

export const COLOR_TIENDA: Record<ColorToken, ColorTienda> =
  Object.fromEntries(
    COLOR_TOKENS.map((t) => [
      t,
      {
        id: sinAcentos(COLOR_LABEL[t]),
        label: COLOR_LABEL[t],
        muestra: [COLOR_HEX[t]],
        filtra: true,
        ...DISTINTO_EN_LA_TIENDA[t],
      },
    ]),
  ) as Record<ColorToken, ColorTienda>;
