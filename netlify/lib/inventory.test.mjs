import test from 'node:test';
import assert from 'node:assert/strict';
import { handleInventory } from './inventory.mjs';

const secret = 'a-secure-test-password';
const seed = [
  { id: 1, name: 'Producto base', category: 'Ropa', description: null, price: 100, images: ['catalogo-webp/ropa/base.webp'], sizes: [], availability: 'Disponible' },
  { id: 2, name: 'Producto vendido', category: 'Ropa', description: null, price: 150, images: ['catalogo-webp/ropa/vendido.webp'], sizes: [], availability: 'Vendido' },
];

function createHarness() {
  let data = null;
  let etag = null;
  let revision = 0;
  const openStore = () => ({
    async getWithMetadata() {
      return data === null ? null : { data: structuredClone(data), etag };
    },
    async setJSON(_key, next, condition) {
      if (condition.onlyIfNew && data !== null) return { modified: false };
      if (condition.onlyIfMatch && condition.onlyIfMatch !== etag) return { modified: false };
      data = structuredClone(next);
      etag = `revision-${++revision}`;
      return { modified: true, etag };
    },
  });
  const call = (method, body, authorized = true, admin = true) => handleInventory(
    new Request(`https://catalog.test/.netlify/functions/inventory${admin ? '?admin' : ''}`, {
      method,
      headers: authorized ? { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/json' } : {},
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    }),
    { seed, secret, openStore },
  );
  return { call, publicCatalog: () => call('GET', undefined, false, false) };
}

const fields = {
  name: 'Nueva chamarra',
  category: 'Ropa',
  description: 'Chamarra de prueba',
  availability: 'Disponible',
  price: 250,
  sizes: ['M'],
  sizePrices: {},
  images: ['catalogo-webp/ropa/nueva.webp'],
};

test('admin can add, edit and delete catalog products', async () => {
  const { call, publicCatalog } = createHarness();
  const createdResponse = await call('POST', { revision: null, fields });
  assert.equal(createdResponse.status, 200);
  const created = await createdResponse.json();
  assert.equal(created.product.id, 3);

  const publicResponse = await publicCatalog();
  assert.deepEqual((await publicResponse.json()).map(({ id }) => id), [1, 3]);

  const updatedFields = { ...fields, name: 'Chamarra modificada', price: 275 };
  const updatedResponse = await call('PUT', { id: 3, revision: created.revision, fields: updatedFields });
  assert.equal(updatedResponse.status, 200);
  const updated = await updatedResponse.json();
  assert.equal(updated.product.name, 'Chamarra modificada');

  const baseEditResponse = await call('PUT', {
    id: 1,
    revision: updated.revision,
    fields: { ...seed[0], description: 'Actualizado', sizePrices: {} },
  });
  assert.equal(baseEditResponse.status, 200);
  const baseEdit = await baseEditResponse.json();

  const deletedResponse = await call('DELETE', { id: 3, revision: baseEdit.revision });
  assert.equal(deletedResponse.status, 200);
  assert.equal((await deletedResponse.json()).deleted, 3);
  const adminResponse = await call('GET');
  assert.deepEqual((await adminResponse.json()).products.map(({ id }) => id), [1, 2]);

  const adminCatalog = await call('GET');
  const deletedBaseResponse = await call('DELETE', {
    id: 1,
    revision: (await adminCatalog.json()).revision,
  });
  assert.equal(deletedBaseResponse.status, 200);
  assert.deepEqual((await (await call('GET')).json()).products.map(({ id }) => id), [2]);
});

test('admin rejects unsafe image paths and unauthenticated requests', async () => {
  const { call } = createHarness();
  const invalid = await call('POST', {
    revision: null,
    fields: { ...fields, images: ['javascript:alert(1)'] },
  });
  assert.equal(invalid.status, 400);
  const unauthorized = await call('GET', undefined, false);
  assert.equal(unauthorized.status, 401);
});

