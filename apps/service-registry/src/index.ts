import { buildApp } from './app.js';

const port = parseInt(process.env['SERVICE_REGISTRY_PORT'] ?? '3003', 10);
const host = process.env['HOST'] ?? '0.0.0.0';

const app = await buildApp();
try {
  await app.listen({ port, host });
  app.log.info(`Service Registry listening on ${host}:${port}`);
} catch (err) {
  app.log.error(err);
  process.exit(1);
}
