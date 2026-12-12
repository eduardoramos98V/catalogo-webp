'use strict';

const $ = (id) => document.getElementById(id);
const login = $('login');
const edit = $('edit');
const fields = edit.elements;
const currency = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });
let secret = '';
let revision = null;
let products = [];
let selectedId = null;
let busy = false;
let mode = 'edit';
const status = (text) => { $('status').textContent = text; };
const normalize = (value) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

async function request(method, data) {
  let response;
  try {
    response = await fetch('/.netlify/functions/inventory?admin', {
      method,
      headers: { Authorization: 'Bearer ' + secret, 'Content-Type': 'application/json' },
      body: data === undefined ? undefined : JSON.stringify(data),
      cache: 'no-store',
    });
  } catch {
    throw new Error('No se pudo conectar. Comprueba tu conexión y vuelve a intentarlo.');
  }
  if (response.status === 404) throw new Error('El panel necesita publicarse con Netlify Functions.');
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) throw new Error(result?.error ?? 'El servidor no pudo completar la operación.');
  return result;
}

async function run(message, action) {
  if (busy) return;
  busy = true;
  const controls = [...document.querySelectorAll('button, input, textarea, select')];
  controls.forEach((control) => { control.disabled = true; });
  status(message);
  try {
    await action();
  } catch (error) {
    status(error.message);
  } finally {
    controls.forEach((control) => { control.disabled = false; });
    busy = false;
  }
}

function showProduct(id = selectedId) {
  const item = products.find((product) => product.id === id);
  const creating = mode === 'new';
  edit.hidden = !creating && !item;
  $('save-product').textContent = creating ? 'Agregar artículo' : 'Guardar cambios';
  if (creating) {
    fields.name.value = '';
    fields.category.value = 'Ropa';
    fields.description.value = '';
    fields.availability.value = 'Disponible';
    fields.price.value = '';
    fields.sizes.value = '';
    fields.sizePrices.value = '';
    fields.images.value = '';
    return;
  }
  if (!item) return;
  fields.name.value = item.name;
  fields.category.value = item.category;
  fields.description.value = item.description ?? '';
  fields.availability.value = item.availability ?? 'Por confirmar';
  fields.price.value = item.price ?? '';
  fields.sizes.value = item.sizes.join(', ');
  fields.sizePrices.value = Object.entries(item.sizePrices ?? {}).map(([size, price]) => size + ' = ' + price).join('\n');
  fields.images.value = item.images.join('\n');
}

function deleteProduct(id) {
  const item = products.find((product) => product.id === id);
  if (!item || !window.confirm(`¿Eliminar "${item.name}" del catálogo? Esta acción no se puede deshacer desde el panel.`)) return;
  run('Eliminando artículo…', async () => {
    const result = await request('DELETE', { id, revision });
    revision = result.revision;
    products = products.filter((product) => product.id !== id);
    if (selectedId === id) {
      selectedId = null;
      mode = 'edit';
      edit.hidden = true;
    }
    renderList();
    status(`Artículo ${String(id).padStart(2, '0')} eliminado.`);
  });
}

function renderList() {
  const query = normalize($('search').value.trim());
  const matches = products.filter((product) => normalize(product.id + ' ' + product.name).includes(query));
  const rows = matches.map((item) => {
    const row = document.createElement('article');
    row.className = 'product-row';
    row.setAttribute('role', 'listitem');
    if (item.id === selectedId) row.classList.add('is-selected');

    const info = document.createElement('div');
    info.className = 'product-info';
    const name = document.createElement('p');
    name.className = 'product-name';
    name.textContent = `${String(item.id).padStart(2, '0')} · ${item.name}`;
    const details = document.createElement('p');
    details.className = 'product-meta';
    const price = Number.isFinite(item.price) ? currency.format(item.price) : 'Precio por confirmar';
    details.textContent = `${item.category} · ${price} · ${item.availability ?? 'Por confirmar'}`;
    info.append(name, details);

    const actions = document.createElement('div');
    actions.className = 'product-actions';
    const editButton = document.createElement('button');
    editButton.type = 'button';
    editButton.textContent = 'Editar';
    editButton.setAttribute('aria-label', `Editar ${item.name}`);
    editButton.addEventListener('click', () => {
      selectedId = item.id;
      mode = 'edit';
      renderList();
      showProduct(item.id);
      status(`Editando referencia ${String(item.id).padStart(2, '0')}.`);
      edit.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    const deleteButton = document.createElement('button');
    deleteButton.type = 'button';
    deleteButton.className = 'danger';
    deleteButton.textContent = 'Eliminar';
    deleteButton.setAttribute('aria-label', `Eliminar ${item.name}`);
    deleteButton.addEventListener('click', () => deleteProduct(item.id));
    actions.append(editButton, deleteButton);
    row.append(info, actions);
    return row;
  });
  $('product-list').replaceChildren(...rows);
  $('empty-list').hidden = matches.length > 0;
  $('category-options').replaceChildren(...[...new Set(products.map(({ category }) => category))]
    .map((category) => new Option(category)));
}

async function load() {
  const previousSelection = selectedId;
  ({ products, revision } = await request('GET'));
  login.hidden = true;
  $('inventory').hidden = false;
  mode = 'edit';
  renderList();
  if (products.some(({ id }) => id === previousSelection)) {
    selectedId = previousSelection;
    renderList();
    showProduct(previousSelection);
  } else {
    selectedId = null;
    edit.hidden = true;
  }
  status('Inventario actualizado.');
}

login.addEventListener('submit', (event) => {
  event.preventDefault();
  run('Entrando…', async () => {
    secret = login.elements.password.value;
    try { await load(); } catch (error) { secret = ''; throw error; }
    login.reset();
  });
});

$('refresh').onclick = () => run('Cargando inventario…', load);
$('logout').onclick = () => {
  secret = '';
  revision = null;
  products = [];
  selectedId = null;
  mode = 'edit';
  $('search').value = '';
  renderList();
  edit.hidden = true;
  $('inventory').hidden = true;
  login.hidden = false;
  status('Sesión cerrada.');
  login.elements.password.focus();
};
$('new-product').onclick = () => {
  selectedId = null;
  mode = 'new';
  renderList();
  showProduct();
  fields.name.focus();
};
$('search').addEventListener('input', renderList);
$('cancel-edit').onclick = () => {
  selectedId = null;
  mode = 'edit';
  edit.hidden = true;
  renderList();
};

edit.addEventListener('submit', (event) => {
  event.preventDefault();
  run(mode === 'new' ? 'Agregando artículo…' : 'Guardando cambios…', async () => {
    const sizePrices = Object.create(null);
    for (const line of fields.sizePrices.value.split('\n').filter((line) => line.trim())) {
      const match = line.match(/^\s*([^=]+?)\s*=\s*(\d+(?:\.\d{1,2})?)\s*$/);
      if (!match || Object.hasOwn(sizePrices, match[1])) throw new Error('Escribe cada precio como talla = precio, por ejemplo 8 = 260.');
      sizePrices[match[1]] = Number(match[2]);
    }
    const data = {
      revision,
      fields: {
        name: fields.name.value,
        category: fields.category.value,
        description: fields.description.value,
        price: fields.price.value === '' ? null : fields.price.valueAsNumber,
        sizes: fields.sizes.value.split(',').map((size) => size.trim()).filter(Boolean),
        availability: fields.availability.value,
        sizePrices,
        images: fields.images.value.split('\n').map((image) => image.trim()).filter(Boolean),
      },
    };
    const creating = mode === 'new';
    if (!creating) data.id = selectedId;
    const result = await request(creating ? 'POST' : 'PUT', data);
    revision = result.revision;
    if (creating) products.push(result.product);
    else products = products.map((item) => item.id === result.product.id ? result.product : item);
    selectedId = result.product.id;
    mode = 'edit';
    $('search').value = '';
    renderList();
    showProduct(selectedId);
    status(creating ? `Artículo agregado con referencia ${String(selectedId).padStart(2, '0')}.` : 'Cambios guardados.');
  });
});
