import type { Plugin } from 'vite';
import { handleViaIAApiRequest } from './router.ts';

export function viaiaBackendPlugin(): Plugin {
  return {
    name: 'viaia-backend-api',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const handled = await handleViaIAApiRequest(req, res);
        if (!handled) {
          next();
        }
      });
    },
    configurePreviewServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const handled = await handleViaIAApiRequest(req, res);
        if (!handled) {
          next();
        }
      });
    },
  };
}
