/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#1A1A1A",
        cream: "#F3EFE4",
        pink: "#F26D9E",
        orange: "#F26430",
        celeste: "#8FC5E8",
        verde: "#7CB562",
        lila: "#B8A4E3",
        petroleo: "#2F5D62",
        amarillo: "#F4C542",
        // Los dos del logo: acento de la tienda (el panel sigue con los de antes)
        rojo: "#D3202B",
        rosa: "#F59BC1",
        // Solo para texto sobre cream/blanco: ver la regla en globals.css
        "pink-ink": "#A94C6F",
        "orange-ink": "#AB4622",
        "verde-ink": "#517640",
        "lila-ink": "#755AAF",
        "celeste-ink": "#337099",
        // Pliego, la línea de escritorio: paleta "Acero y salvia". Solo se usa
        // en /pliego y en el bloque de la home. Reglas: sistema de marca de
        // Pliego (salvia en un solo lugar por pieza, nunca como texto).
        pliego: {
          fondo: "#F2F0EB",
          superficie: "#FAF9F6",
          linea: "#DCD8CF",
          piedra: "#8A8F8C",
          tinta: "#2F3234",
          "tinta-suave": "#5F6462",
          salvia: "#9FB3A0",
          "salvia-texto": "#4F6B54",
          "salvia-suave": "#E3EAE2",
        },
      },
      fontFamily: {
        sans: ["Lato", "system-ui", "sans-serif"],
        serif: ['"Instrument Serif"', "Georgia", "serif"],
        mono: ['"DM Mono"', "ui-monospace", "monospace"],
        // Pliego: Manrope para leer, IBM Plex Mono para medidas y datos.
        // Se cargan solo en las páginas de Pliego (ver lib/pliego.ts).
        pliego: ["Manrope", "system-ui", "sans-serif"],
        "pliego-mono": ['"IBM Plex Mono"', "ui-monospace", "monospace"],
      },
      keyframes: {
        marquee: {
          from: { transform: "translateX(0)" },
          to: { transform: "translateX(-50%)" },
        },
        // Pliego: la portada entra una sola vez, de abajo hacia arriba.
        "pliego-entrar": {
          from: { opacity: "0", transform: "translateY(12px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
      },
      animation: {
        marquee: "marquee 28s linear infinite",
        "pliego-entrar": "pliego-entrar 0.7s cubic-bezier(0.16, 1, 0.3, 1) both",
      },
    },
  },
  plugins: [],
};
