import { getStore } from '@netlify/blobs';
import seed from '../../products.json' with { type: 'json' };
import { handleInventory } from '../lib/inventory.mjs';

export default (request, context) => handleInventory(request, {
  seed,
  secret: process.env.CATALOG_ADMIN_PASSWORD,
  openStore: () => getStore({ name: context.deploy.context === 'production' ? 'catalog-inventory' : 'catalog-preview', consistency: 'strong' }),
});
