// Slappy Cat server: static files + tiny JSON API + SQLite (node:sqlite).
// Zero npm dependencies. Scores are never trusted: the client uploads its
// input log and the server re-simulates the run with the shared engine.
// This file is the entrypoint (`node server/server.js`); the modules live beside it.
import { PORT, HOST, DATA_DIR } from './config.js';
import { server } from './app.js';
import { db } from './db/index.js';

export { server, db };
export { nameKey } from './names.js';

if (process.env.NODE_ENV !== 'test' || process.env.LISTEN === '1') {
  server.listen(PORT, HOST, () => console.log(`Slappy Cat on http://${HOST}:${server.address().port} (data: ${DATA_DIR})`));
}
process.on('unhandledRejection', (e) => console.error('unhandledRejection', e));
process.on('uncaughtException', (e) => { console.error('uncaughtException', e); process.exit(1); }); // Docker restarts us clean
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => { server.close(); db.close(); process.exit(0); });
