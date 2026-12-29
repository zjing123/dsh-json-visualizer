import { readFileSync } from 'node:fs';

export const inject = ['webServer'];

const WORKER_PATH = '/dsh-yaml-visualizer/elk-worker.js';
const WORKER_URL = new URL('../../lib/assets/elk-worker.min.js', import.meta.url);

/**
 * Serve the packaged ELK worker for the YAML component so the graph view can
 * construct it under the web client's content security policy.
 * @param ctx - owning Host plugin context.
 */
export function apply(ctx) {
  const worker = readFileSync(WORKER_URL);
  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: WORKER_PATH,
    resource: async () => new Response(worker, {
      headers: {
        'content-type': 'text/javascript; charset=utf-8',
        'cache-control': 'no-store',
      },
    }),
  }), 'yaml visualizer: elk worker route');
}
