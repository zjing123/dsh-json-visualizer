import { readFileSync } from 'node:fs';

export const inject = ['webServer'];

const WORKER_PATH = '/dsh-json-visualizer/elk-worker.js';

/**
 * Serve the packaged ELK worker from the application origin so the JSONCrack canvas can
 * construct it under the web client's content security policy.
 * @param ctx - owning Host plugin context.
 */
export function apply(ctx) {
  const worker = readFileSync(new URL('./assets/elk-worker.min.js', import.meta.url));
  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: WORKER_PATH,
    resource: async () => new Response(worker, {
      headers: {
        'content-type': 'text/javascript; charset=utf-8',
        'cache-control': 'no-store',
      },
    }),
  }), 'json visualizer: elk worker route');
}
