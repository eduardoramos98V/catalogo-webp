# Administrar Ventas José Ramos

El panel y sus funciones se conservan como código fuente para habilitarse en una publicación futura. La compilación estática actual no copia los archivos `admin/` a `dist/`, por lo que `/admin/` no está disponible en esta versión. Cuando se habilite, cada artículo tendrá acciones **Editar** y **Eliminar**; el panel también permite agregar productos y actualizar los demás campos.

Al crear una ficha, el sistema asigna la siguiente referencia disponible. Para imágenes usa una ruta pública del sitio, como `catalogo-webp/ropa/producto.webp`, o una URL HTTPS. Una imagen local nueva debe agregarse al proyecto y publicarse antes de que pueda mostrarse. Eliminar una ficha en el panel no borra el archivo de imagen del proyecto.

## Activación en Netlify

1. Conecta el repositorio del proyecto al sitio de Netlify existente, o publica el proyecto completo con Netlify CLI. El proyecto incluye `netlify.toml` para configurar la compilación y la función. Una carga manual de solo `dist/` no activa la función.
2. Agrega `CATALOG_ADMIN_PASSWORD` en las variables de entorno del sitio para Functions y producción. Usa una clave aleatoria de al menos 16 caracteres. Guárdala solo en Netlify y en tu gestor de contraseñas.
3. Publica en producción y abre `/admin/` en el dominio del sitio.

El inventario inicial sale de `products.json`. Las ediciones, nuevas fichas y eliminaciones se guardan como cambios sobre ese catálogo base; no se pierden al publicar otra versión. Para usar nuevas imágenes locales, agrégalas a `catalogo-webp/` y publica una versión del sitio.
