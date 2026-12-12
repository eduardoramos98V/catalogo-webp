import { createHash, timingSafeEqual } from 'node:crypto';

const key = 'product-overrides';
const hash = (value) => createHash('sha256').update(value).digest();
const json = (body, status = 200) => Response.json(body, {
  status,
  headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
});
const validPrice = (value) => typeof value === 'number' && Number.isFinite(value)
  && value >= 0 && value <= 1000000 && Math.abs(Math.round(value * 100) - value * 100) < 0.000001;

function validImage(image) {
  if (typeof image !== 'string' || image.length > 500 || image.trim() !== image) return false;
  if (image.startsWith('https://')) {
    try {
      const url = new URL(image);
      return url.protocol === 'https:' && !url.username && !url.password;
    } catch {
      return false;
    }
  }
  return /^(?:catalogo-webp|assets)\/[A-Za-z0-9._/-]+\.(?:webp|png|jpe?g)$/i.test(image)
    && !image.split('/').includes('..');
}

function readFields(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const { name, category, description, availability, price, sizes, sizePrices, images } = input;
  if (typeof name !== 'string' || !name.trim() || name.length > 120
      || typeof category !== 'string' || !category.trim() || category.length > 60
      || !(description === null || typeof description === 'string')
      || (typeof description === 'string' && description.length > 1200)
      || !['Disponible', 'Vendido', 'Por confirmar'].includes(availability)
      || !(price === null || validPrice(price))
      || !Array.isArray(sizes) || sizes.length > 30 || new Set(sizes).size !== sizes.length
      || !sizes.every((size) => typeof size === 'string' && size.trim() === size && size.length > 0 && size.length <= 30)
      || !Array.isArray(images) || images.length < 1 || images.length > 10 || !images.every(validImage)
      || !sizePrices || typeof sizePrices !== 'object' || Array.isArray(sizePrices)) return null;
  const prices = Object.entries(sizePrices);
  if (!prices.every(([size, value]) => sizes.includes(size) && validPrice(value))
      || (prices.length > 0 && prices.length !== sizes.length)) return null;
  return {
    name: name.trim(),
    category: category.trim(),
    description: typeof description === 'string' ? description.trim() || null : null,
    availability,
    sizes,
    price: prices.length ? Math.min(...prices.map(([, value]) => value)) : price,
    sizePrices: prices.length ? Object.fromEntries(prices) : null,
    images,
  };
}

function readState(data) {
  if (data?.version === 2 && data.overrides && typeof data.overrides === 'object'
      && Array.isArray(data.added) && Array.isArray(data.deleted)) return data;
  return { version: 2, overrides: data ?? {}, added: [], deleted: [] };
}

function makeCatalog(seed, state) {
  const deleted = new Set(state.deleted);
  return [
    ...seed.filter(({ id }) => !deleted.has(id))
      .map((product) => ({ ...product, ...state.overrides[product.id] })),
    ...state.added,
  ];
}

async function readBody(request) {
  const body = await request.text();
  if (body.length > 32000) return { error: json({ error: 'La solicitud es demasiado larga.' }, 413) };
  try {
    return { value: JSON.parse(body) };
  } catch {
    return { error: json({ error: 'La solicitud no es válida.' }, 400) };
  }
}

export async function handleInventory(request, { seed, secret, openStore }) {
  const method = request.method;
  if (!['GET', 'POST', 'PUT', 'DELETE'].includes(method)) return json({ error: 'Método no permitido.' }, 405);
  const editing = method !== 'GET';
  const admin = editing || new URL(request.url).searchParams.has('admin');
  if (admin) {
    if (!secret || secret.length < 16) return json({ error: 'Configura CATALOG_ADMIN_PASSWORD en Netlify con al menos 16 caracteres.' }, 503);
    const supplied = request.headers.get('Authorization') ?? '';
    if (!timingSafeEqual(hash(supplied), hash('Bearer ' + secret))) return json({ error: 'Clave incorrecta.' }, 401);
  }

  try {
    const store = openStore();
    const saved = await store.getWithMetadata(key, { type: 'json' });
    const state = readState(saved?.data);
    const revision = saved?.etag ?? null;
    const catalog = makeCatalog(seed, state);
    if (method === 'GET') return admin
      ? json({ products: catalog, revision })
      : json(catalog.filter((product) => product.availability !== 'Vendido'));

    const parsed = await readBody(request);
    if (parsed.error) return parsed.error;
    const input = parsed.value;
    if (!input || typeof input !== 'object' || Array.isArray(input)) {
      return json({ error: 'La solicitud no es válida.' }, 400);
    }
    const conflict = () => json({ error: 'El inventario cambió en otra sesión. Recarga el panel antes de guardar.' }, 409);
    if (input?.revision !== revision) return conflict();

    let updatedState = state;
    let product;
    if (method === 'POST') {
      const fields = readFields(input?.fields);
      if (!fields) return json({ error: 'Revisa el nombre, la categoría, las imágenes, las tallas y los precios.' }, 400);
      const id = Math.max(
        0,
        ...seed.map(({ id: productId }) => productId),
        ...state.added.map(({ id: productId }) => productId),
        ...state.deleted,
      ) + 1;
      product = { id, ...fields };
      updatedState = { ...state, added: [...state.added, product] };
    } else {
      if (!Number.isInteger(input?.id) || !catalog.some(({ id }) => id === input.id)) {
        return json({ error: 'No se encontró el producto.' }, 404);
      }
      if (method === 'DELETE') {
        const isAdded = state.added.some(({ id }) => id === input.id);
        updatedState = isAdded
          ? {
            ...state,
            added: state.added.filter(({ id }) => id !== input.id),
            deleted: [...new Set([...state.deleted, input.id])],
          }
          : { ...state, deleted: [...new Set([...state.deleted, input.id])] };
      } else {
        const fields = readFields(input?.fields);
        if (!fields) return json({ error: 'Revisa el nombre, la categoría, las imágenes, las tallas y los precios.' }, 400);
        product = { ...catalog.find(({ id }) => id === input.id), ...fields };
        const isAdded = state.added.some(({ id }) => id === input.id);
        updatedState = isAdded
          ? { ...state, added: state.added.map((item) => item.id === input.id ? product : item) }
          : { ...state, overrides: { ...state.overrides, [input.id]: fields } };
      }
    }

    const result = await store.setJSON(key, updatedState,
      revision === null ? { onlyIfNew: true } : { onlyIfMatch: revision });
    if (!result.modified) return conflict();
    return json({
      ...(product ? { product } : {}),
      ...(method === 'DELETE' ? { deleted: input.id } : {}),
      revision: result.etag,
    });
  } catch (error) {
    console.error('Error de inventario:', error.message);
    return json({ error: 'El inventario no está disponible en este momento.' }, 503);
  }
}
