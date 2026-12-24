// Construye «La casa» como sitio estático para GitHub Pages.
// Uso: bun publicar/build-publico.mjs [carpeta-de-salida]
// Salida por defecto: publicar/dist (index.html + JS/CSS + vídeo y póster).
// Ver PUBLICAR.md para la guía completa de publicación gratuita.
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import tailwind from "bun-plugin-tailwind";

const publicarDir = dirname(fileURLToPath(import.meta.url));
const rootDir = resolve(publicarDir, "..");
const outdir = process.argv[2] ? resolve(process.argv[2]) : join(publicarDir, "dist");

// En público no hay backend de Muse: api.ts se enlaza a un sustituto que
// hace fallar las acciones al instante y el juego usa localStorage.
const spaceSdkShim = {
  name: "space-sdk-shim",
  setup(build) {
    build.onResolve({ filter: /^@hatch\/space-sdk\/client$/ }, () => ({
      path: join(publicarDir, "space-sdk-shim.ts"),
    }));
  },
};

const result = await Bun.build({
  entrypoints: [join(publicarDir, "main-publico.tsx")],
  outdir,
  target: "browser",
  minify: true,
  sourcemap: "none",
  define: { "process.env.NODE_ENV": '"production"' },
  naming: {
    entry: "[name]-[hash].js",
    chunk: "[name]-[hash].js",
    asset: "assets/[name]-[hash].[ext]",
  },
  plugins: [tailwind, spaceSdkShim],
});

if (!result.success) {
  for (const log of result.logs) console.error(log);
  process.exit(1);
}

// bun-plugin-tailwind emite el CSS como un segundo «JS» con contenido CSS:
// se renombra a .css para enlazarlo desde index.html.
const outputPaths = [];
for (const output of result.outputs) {
  let path = output.path;
  if (path.endsWith(".js")) {
    const head = (await readFile(path, "utf8")).slice(0, 200);
    if (head.startsWith("/*! tailwindcss") || head.startsWith("@layer")) {
      const cssPath = path.replace(/\.js$/, ".css");
      await rename(path, cssPath);
      path = cssPath;
    }
  }
  outputPaths.push({ path, size: output.size });
}

const jsEntry = outputPaths
  .filter((o) => o.path.endsWith(".js"))
  .map((o) => o.path.slice(outdir.length + 1))
  .find((f) => f.startsWith("main-publico"));
if (!jsEntry) {
  console.error("No se ha generado el JS principal");
  process.exit(1);
}
const cssFiles = outputPaths
  .filter((o) => o.path.endsWith(".css"))
  .map((o) => o.path.slice(outdir.length + 1));
const cssLinks = cssFiles.map((f) => `    <link rel="stylesheet" href="./${f}" />`).join("\n");

const indexHtml = `<!doctype html>
<html lang="es">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, user-scalable=no, interactive-widget=resizes-content" />
    <meta name="color-scheme" content="light" />
    <meta name="description" content="La casa: entra, ponte tu jersey navideño y pasea por la casa con quien esté conectado." />
    <link rel="icon" href="data:," />
    <title>La casa</title>
${cssLinks}
  </head>
  <body>
    <div data-la-casa-root=""></div>
    <script src="./${jsEntry}" type="module"></script>
  </body>
</html>
`;

await mkdir(outdir, { recursive: true });
await writeFile(join(outdir, "index.html"), indexHtml);
// GitHub Pages: sin Jekyll, para que sirva los archivos tal cual.
await writeFile(join(outdir, ".nojekyll"), "");

console.log(`La casa (público) construido en ${outdir}`);
for (const output of outputPaths) {
  console.log(`  ${output.path.slice(outdir.length + 1)} (${Math.round(output.size / 1024)} KB)`);
}
