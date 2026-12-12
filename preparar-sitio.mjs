import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';

// Copia generada para navegadores que bloquean fetch() desde archivos locales.
const products = JSON.parse(await readFile('products.json', 'utf8'));
await writeFile('products-local.js', 'window.localCatalog = ' + JSON.stringify(products) + ';\n', 'utf8');

await mkdir('dist', { recursive: true });
await rm('dist/admin', { recursive: true, force: true });
await Promise.all([
  cp('ventas-jose-ramos.html', 'dist/index.html'),
  ...['assets', 'catalogo-webp', 'catalogo.js', 'products.json', 'products-local.js'].map((path) =>
    cp(path, 'dist/' + path, { recursive: true })
  ),
]);
