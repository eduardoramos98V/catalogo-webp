# Ventas José Ramos

Catálogo web estático con una función de inventario de Netlify y un panel protegido para administrar productos.

## Estructura

- `ventas-jose-ramos.html`, `catalogo.js`: tienda.
- `admin/`: código fuente del panel de administración; no se incluye en la publicación estática actual.
- `products.json`: catálogo inicial y fuente de verdad de los productos.
- `catalogo-webp/`: imágenes fuente referenciadas por el catálogo.
- `netlify/functions/`, `netlify/lib/`: API de inventario y sus pruebas.
- `assets/`: logotipo, imágenes decorativas e iconos.
- `preparar-sitio.mjs`: genera `products-local.js` y la publicación estática `dist/`, sin el panel admin.
- `archivo-originales/`: copias archivadas de las imágenes antiguas; no las usa la tienda.
- `dist/`: salida generada, excluida de Git. No editarla manualmente.

## Desarrollo local

Requiere Node.js `22.12` o posterior. Copia `.env.example` a `.env` y configura `CATALOG_ADMIN_PASSWORD` con una clave aleatoria de al menos 16 caracteres. El archivo `.env` es local: no se debe publicar ni compartir.

```powershell
npm install
npm run dev
```

Abre `http://localhost:8888/` para la tienda y `http://localhost:8888/admin/` para el panel. El servidor Live Server no ejecuta las funciones de Netlify.

## Compilar y probar

```powershell
npm run build
npm test
```

Netlify usa `netlify.toml` para compilar y publicar `dist/`. La publicación actual no contiene el panel admin. La tienda carga los datos de `products.json` si la función de inventario no está disponible. Conserva el proyecto completo al publicar desde un repositorio; para una carga estática manual, usa `dist/`.

## Agregar productos e imágenes

Agrega o edita fichas en `products.json`; asigna referencias únicas y rutas de imagen bajo `catalogo-webp/`. Ejecuta el build para regenerar los archivos de salida. Los cambios hechos desde el panel se guardan en Netlify Blobs y no actualizan el archivo fuente `products.json`.
