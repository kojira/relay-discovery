import { query } from './src/net.js';
const u = process.argv[2];
const t = Date.now();
const evs = await query([u], { kinds: [1], limit: 3 });
console.log(u, 'kind1 newest', evs.length ? Math.round(Date.now()/1000 - Math.max(...evs.map(e=>e.created_at)))+'s ago' : 'none', `${Date.now()-t}ms`);
process.exit(0);
