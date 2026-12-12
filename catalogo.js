'use strict';

// Número comercial con código de país, solo dígitos.
const WHATSAPP = '526641258368';
const $ = (id) => document.getElementById(id);
const normalize = (text) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
const currency = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });
const state = { category: 'Todos', order: 'default', min: null, max: null };
const homeTiles = [['Ropa', 1], ['Cocina', 38], ['Cobertores', 34], ['Calzado', 39]];
const featuredIds = [34, 1, 38, 39];
let products = [];

function button(label, onClick) {
  const node = document.createElement('button');
  node.type = 'button';
  node.textContent = label;
  node.addEventListener('click', onClick);
  return node;
}

function photo(path, alt = '') {
  const image = document.createElement('img');
  image.src = path;
  image.alt = alt;
  image.loading = 'lazy';
  image.decoding = 'async';
  return image;
}

function formatPrice(product) {
  if (!Number.isFinite(product.price)) return 'Consultar precio';
  const prefix = product.sizePrices && Object.values(product.sizePrices).some((price) => price !== product.price)
    ? 'Desde '
    : '';
  return prefix + currency.format(product.price) + ' MXN';
}

function contact(product) {
  const message = product
    ? `Hola, me interesa ${product.name} (ref. ${String(product.id).padStart(2, '0')}). ¿Me pueden compartir más información?`
    : 'Hola, me gustaría consultar el catálogo de Ventas José Ramos.';
  if (/^[1-9]\d{7,14}$/.test(WHATSAPP)) {
    window.open('https://wa.me/' + WHATSAPP + '?text=' + encodeURIComponent(message), '_blank', 'noopener,noreferrer');
    return;
  }
  $('message-text').textContent = message;
  $('copy-message').textContent = 'Copiar consulta';
  $('contact-dialog').showModal();
}

function detail(product) {
  $('detail-name').textContent = product.name;
  const image = $('detail-img');
  const photos = $('detail-photos');
  const choices = product.images.length > 1
    ? product.images.map((_, index) => button('Foto ' + (index + 1), () => selectPhoto(index)))
    : [];
  function selectPhoto(index) {
    image.src = product.images[index];
    image.alt = choices.length ? product.name + ' · Foto ' + (index + 1) : product.name;
    choices.forEach((choice, position) => choice.setAttribute('aria-pressed', String(position === index)));
  }
  photos.replaceChildren(...choices);
  photos.hidden = choices.length === 0;
  selectPhoto(0);
  $('detail-price').textContent = formatPrice(product);
  $('detail-description').textContent = product.description ?? '';
  $('detail-description').hidden = !product.description;
  const meta = $('detail-meta');
  meta.replaceChildren();
  for (const [term, value] of [
    ['Referencia', String(product.id).padStart(2, '0')],
    ['Categoría', product.category],
    ['Tallas', product.sizes.map((size) => {
      const price = product.sizePrices?.[size];
      return Number.isFinite(price) ? size + ' · ' + currency.format(price) + ' MXN' : size;
    }).join(' / ') || 'Por confirmar'],
    ['Disponibilidad', product.availability ?? 'Por confirmar'],
  ]) {
    const title = document.createElement('dt');
    const description = document.createElement('dd');
    title.textContent = term;
    description.textContent = value;
    meta.append(title, description);
  }
  $('detail-contact').onclick = () => contact(product);
  $('detail').showModal();
}

function card(product) {
  const article = document.createElement('article');
  article.className = 'card';
  article.innerHTML = '<div class="card-body"><p class="price"></p></div>';
  const imageButton = button('', () => detail(product));
  imageButton.className = 'photo';
  imageButton.setAttribute('aria-label', 'Ver detalle de ' + product.name);
  imageButton.append(photo(product.images[0]));
  article.prepend(imageButton);
  const name = button(product.name, () => detail(product));
  name.className = 'product-name';
  const body = article.querySelector('.card-body');
  body.prepend(name);
  const price = article.querySelector('.price');
  price.textContent = formatPrice(product);
  price.classList.toggle('pending', !Number.isFinite(product.price));
  const query = button('Consultar', () => contact(product));
  query.className = 'consult';
  query.setAttribute('aria-label', 'Consultar sobre ' + product.name);
  query.insertAdjacentHTML('afterbegin', '<i data-lucide="message-circle" aria-hidden="true"></i>');
  body.append(query);
  return article;
}

function render() {
  const terms = normalize($('search').value).trim().split(/\s+/).filter(Boolean);
  const hasRange = state.min !== null || state.max !== null;
  const matches = products.filter((product) => {
    const searchable = normalize([product.id, String(product.id).padStart(2, '0'), product.name, product.category, product.description].join(' '));
    return (state.category === 'Todos' || product.category === state.category)
      && terms.every((term) => searchable.includes(term))
      && (!hasRange || (product.sizePrices ? Object.values(product.sizePrices) : [product.price])
        .some((price) => Number.isFinite(price) && price >= (state.min ?? 0) && price <= (state.max ?? Infinity)));
  });
  if (state.order === 'az') matches.sort((a, b) => a.name.localeCompare(b.name, 'es-MX'));
  if (state.order === 'asc' || state.order === 'desc') {
    matches.sort((a, b) => {
      if (a.price === null) return b.price === null ? 0 : 1;
      if (b.price === null) return -1;
      return state.order === 'asc' ? a.price - b.price : b.price - a.price;
    });
  }
  $('count').textContent = `${matches.length} ${matches.length === 1 ? 'producto' : 'productos'}`;
  $('products').replaceChildren(...matches.map(card));
  for (const chip of $('categories').children) {
    const active = chip.textContent === state.category;
    chip.classList.toggle('active', active);
    chip.setAttribute('aria-pressed', String(active));
  }
  if (!matches.length) {
    const empty = document.createElement('p');
    empty.className = 'empty';
    empty.textContent = 'No encontramos productos con esos filtros.';
    $('products').append(empty);
  }
  lucide.createIcons();
}

function updateView() {
  const home = location.hash !== '#catalogo';
  $('home-view').hidden = !home;
  $('catalog-view').hidden = home;
  for (const [id, active] of [['home', home], ['catalogue', !home]]) {
    $(id).classList.toggle('active', active);
    if (active) $(id).setAttribute('aria-current', 'page');
    else $(id).removeAttribute('aria-current');
  }
}

function go(view) {
  if (location.hash === '#' + view) window.scrollTo(0, 0);
  else location.hash = view;
}

function selectCategory(category) {
  state.category = category;
  render();
  go('catalogo');
}

$('search').addEventListener('input', render);
$('search').form.addEventListener('submit', (event) => event.preventDefault());
$('home-search').addEventListener('submit', (event) => {
  event.preventDefault();
  Object.assign(state, { category: 'Todos', min: null, max: null });
  $('search').value = event.currentTarget.elements.query.value;
  render();
  go('catalogo');
});
$('home').onclick = () => go('inicio');
$('catalogue').onclick = () => go('catalogo');
$('contact').onclick = () => contact();
$('open-menu').onclick = () => $('menu-dialog').showModal();
window.addEventListener('hashchange', () => {
  updateView();
  window.scrollTo(0, 0);
});
document.querySelectorAll('[data-close]').forEach((control) => {
  control.onclick = () => control.closest('dialog').close();
});

const minInput = $('min-price');
const maxInput = $('max-price');
$('open-filter').onclick = () => {
  $('category-filter').value = state.category;
  $('sort').value = state.order;
  minInput.value = state.min ?? '';
  maxInput.value = state.max ?? '';
  maxInput.setCustomValidity('');
  $('filter-dialog').showModal();
};
for (const input of [minInput, maxInput]) {
  input.addEventListener('input', () => maxInput.setCustomValidity(''));
}
$('apply-filter').onclick = () => {
  if (!minInput.reportValidity() || !maxInput.reportValidity()) return;
  const min = minInput.value === '' ? null : minInput.valueAsNumber;
  const max = maxInput.value === '' ? null : maxInput.valueAsNumber;
  if (min !== null && max !== null && min > max) {
    maxInput.setCustomValidity('El precio máximo debe ser mayor o igual al mínimo.');
    maxInput.reportValidity();
    return;
  }
  Object.assign(state, { min, max, category: $('category-filter').value, order: $('sort').value });
  $('filter-dialog').close();
  render();
};
$('reset').onclick = () => {
  Object.assign(state, { category: 'Todos', order: 'default', min: null, max: null });
  $('search').value = '';
  $('filter-dialog').close();
  render();
};

$('copy-message').onclick = async () => {
  const message = $('message-text');
  try {
    await navigator.clipboard.writeText(message.textContent);
    $('copy-message').textContent = 'Consulta copiada';
  } catch {
    const range = document.createRange();
    range.selectNodeContents(message);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  }
};

async function loadCatalog() {
  try {
    if (location.protocol === 'file:') {
      products = window.localCatalog;
    } else {
      let response = await fetch('/.netlify/functions/inventory', { cache: 'no-store' });
      if (response.status === 404) response = await fetch('products.json');
      if (!response.ok) throw new Error('HTTP ' + response.status);
      products = await response.json();
    }
    if (!Array.isArray(products)) throw new Error('Inventario inválido');
    const categories = ['Todos', ...new Set(products.map((product) => product.category))];
    $('category-filter').replaceChildren(...categories.map((category) => new Option(category, category)));
    for (const category of categories) {
      const chip = button(category, () => selectCategory(category));
      chip.className = 'chip';
      $('categories').append(chip);
      const link = button(category, () => {
        $('menu-dialog').close();
        selectCategory(category);
      });
      link.className = 'dialog-link';
      $('menu-items').append(link);
    }
    const byId = new Map(products.map((product) => [product.id, product]));
    for (const [category, id] of homeTiles) {
      const product = byId.get(id);
      if (!product) continue;
      const tile = button(category, () => {
        Object.assign(state, { min: null, max: null });
        $('search').value = '';
        selectCategory(category);
      });
      tile.prepend(photo(product.images[0]));
      $('home-categories').append(tile);
    }
    $('featured').replaceChildren(...featuredIds.map((id) => byId.get(id)).filter(Boolean).map(card));
    $('load-state').hidden = true;
    render();
  } catch (error) {
    $('load-state').textContent = 'No se pudo cargar el catálogo. Comprueba que los archivos del sitio estén juntos y vuelve a abrir la página.';
    console.error(error);
  }
}

updateView();
lucide.createIcons();
loadCatalog();
