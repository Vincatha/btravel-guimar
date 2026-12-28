import { build as bundleGlass } from "esbuild";
import fs from "node:fs";
import path from "node:path";
import yaml from "js-yaml";

// Aseguramos que la carpeta de itinerarios cifrados existe aunque no se haya
// ejecutado todavía el script de cifrado (evita errores de passthrough).
fs.mkdirSync("src/_generated/private", { recursive: true });

export default function (eleventyConfig) {
  eleventyConfig.on("eleventy.before", async () => {
    await bundleGlass({
      entryPoints: ["src/assets/js/pasos-liquidglass.js"],
      outfile: "src/_generated/glass/pasos-liquidglass.js",
      bundle: true, minify: true, format: "esm", target: "es2020",
      define: { "process.env.NODE_ENV": '"production"' }, legalComments: "eof"
    });
  });
  eleventyConfig.addPassthroughCopy({ "src/_generated/glass": "assets/js" });

  // ---- YAML como formato de datos ------------------------------------------
  eleventyConfig.addDataExtension("yml,yaml", (contents) => yaml.load(contents));

  // ---- Copia de archivos estáticos ----------------------------------------
  eleventyConfig.addPassthroughCopy({ "src/assets/img": "assets/img" });
  eleventyConfig.addPassthroughCopy({ "src/assets/fonts": "assets/fonts" });
  eleventyConfig.addPassthroughCopy({ "src/_generated/private": "private" });
  // Isotipo de la cabecera en formato cuadrado. Safari busca también el PNG en la raíz.
  eleventyConfig.on('eleventy.after', ({dir}) => {
    const touch = Buffer.from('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', 'base64');
    const tab = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAMAAABEpIrGAAAAY1BMVEUAWKYQYqwgbbEwd7dAgrxQjMJgl8dwoc2ArNOPttifwN6vy+O/1enP4O7f6vTv9fn///8CYKUFaaMHcaIJeqEMgp8Oip4Qk50Tm5wVo5oXrJkZtJgcvZYexZUgzZQj1pIl3pG2etFUAAABW0lEQVR4AWMYxEBQXEKMAQHYeGCAm52RAQiE5BUUFGQZ4IBDAAH42RgYGKQUQECMAQY4BJABGwODjAIISDDAABsPBPAKgAA/I4O0AgiIM8AAEwsLCzMDEDDyCAABG4OwvIKCgqwgAwxwCAgI8DCAAKMAEHAwMAhLyUgIMsABh4CAAA8DGPAICAhwMKADDgEBAR4GMOAXEBBgZ0AHHAICAjwMIMDKKyDAz8iADjgEBAR4mDhAgIWRg40BA3AICAjwsAiAAR8bAybgEBAQ4GERgAIuBgzAISAgwMMiAANsDOiAQ0BAgIcBCFi4BICAjwEdcAgICPAwgAGnABAwMaABDgEBAR4GMGARAAIWBjTAISAgwMMABiwCQMDCgAY4BAQEeBjAgEMACJgZ0ACHgIAADwMQMLILAAEfAzrgEEAB7AzogEMAGXAxYAAOAQTg52DABGw8MMDFxsgw6AAAQe4TrbkXt3MAAAAASUVORK5CYII=', 'base64');
    fs.writeFileSync(path.join(dir.output, 'apple-touch-icon.png'), touch);
    fs.writeFileSync(path.join(dir.output, 'favicon-32.png'), tab);
    fs.writeFileSync(path.join(dir.output, 'favicon.svg'), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="67 38 124 124"><rect x="67" y="38" width="124" height="124" rx="24" fill="#0058a6"/><path fill="white" d="M126.605 90.8613C128.493 88.7373 129.624 86.4897 129.624 83.1123V83.1061C129.624 76.3574 125.35 72.1093 117.05 72.1093H88.0062V57.9883H119.69C137.172 57.9883 146.721 67.8613 146.721 81.3587C146.721 87.1134 144.708 91.4849 141.061 95.486C136.663 92.7322 131.755 91.2379 126.605 90.8613ZM122.2 93.9856H108.626V108.107H119.187C127.611 108.107 132.264 112.614 132.264 119.857C132.264 126.735 127.238 131.354 118.938 131.354H104.973V75.6103H88V145.481H120.939C138.166 145.481 149.485 135.237 149.485 119.863C149.485 98.3633 131.631 93.9856 122.2 93.9856Z"/><path fill="#25de91" d="M165.21 55C172.168 55 177.703 60.5077 177.703 67.2811C177.703 74.0545 172.168 79.556 165.21 79.556C158.252 79.556 152.859 74.0545 152.859 67.2749C152.859 60.5015 158.395 55 165.21 55Z"/></svg>');
    const ico = Buffer.from('00000100010020200000010020000000000016000000', 'hex');
    ico.writeUInt32LE(tab.length, 14);
    fs.writeFileSync(path.join(dir.output, 'favicon.ico'), Buffer.concat([ico, tab]));
  });

  eleventyConfig.addWatchTarget("src/assets/");
  eleventyConfig.addWatchTarget("src/content/");

  // ---- Filtros ------------------------------------------------------------
  // Codificación segura para los mensajes de WhatsApp (acentos, ñ, ¿, ?)
  eleventyConfig.addFilter("waText", (s) => encodeURIComponent(String(s || "")));

  // Enlace completo a wa.me con mensaje contextual
  eleventyConfig.addFilter("waLink", (mensaje, numero) => {
    return `https://wa.me/${numero}?text=${encodeURIComponent(String(mensaje || ""))}`;
  });

  // Primeros N elementos de una lista
  eleventyConfig.addFilter("limit", (arr, n) => (Array.isArray(arr) ? arr.slice(0, n) : []));

  // ---- Shortcode de imagen con comprobación en disco ---------------------
  // Si el archivo real existe en src/assets/img/<ruta>, se usa.
  // Si no, se pinta un marcador de posición SVG claramente identificado
  // y se deja un comentario HTML indicando qué archivo hay que colocar.
  eleventyConfig.addShortcode("foto", function (item, opts = {}) {
    const rel = (item && item.archivo) || "";
    const alt = (item && item.alt) || "";
    const etiqueta = ((item && item.placeholder) || alt || "Imagen pendiente").replace(/"/g, "'");
    const clase = opts.clase || "";
    const w = opts.w || 800;
    const h = opts.h || 600;
    const abs = path.join("src/assets/img", rel);

    if (rel && fs.existsSync(abs)) {
      const prioridad = opts.prioridad
        ? ' fetchpriority="high"'
        : ' loading="lazy" decoding="async"';
      return `<img src="/assets/img/${rel}" alt="${alt}" width="${w}" height="${h}"${prioridad} class="${clase}">`;
    }

    const svg =
      "data:image/svg+xml," +
      encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">` +
          `<rect width="100%" height="100%" fill="#F7F8FC"/>` +
          `<rect x="10" y="10" width="${w - 20}" height="${h - 20}" fill="none" stroke="#5478DB" stroke-width="2" stroke-dasharray="9 7"/>` +
          `<text x="50%" y="50%" fill="#4A4F5C" font-family="system-ui,-apple-system,sans-serif" font-size="15" text-anchor="middle" dominant-baseline="middle">IMAGEN PENDIENTE &#183; ${etiqueta}</text>` +
          `</svg>`
      );
    return (
      `<!-- PLACEHOLDER IMAGEN: colocar archivo real en src/assets/img/${rel || "(sin ruta)"} (alt: ${alt}) -->` +
      `<img src="${svg}" alt="" role="presentation" width="${w}" height="${h}" class="${clase} es-placeholder" data-imagen-pendiente="${rel}">`
    );
  });

  // ---- Configuración de directorios -------------------------------------
  return {
    dir: {
      input: "src",
      includes: "_includes",
      data: "_data",
      output: "_site",
    },
    markdownTemplateEngine: "njk",
    htmlTemplateEngine: "njk",
    templateFormats: ["njk", "md", "html"],
  };
}
