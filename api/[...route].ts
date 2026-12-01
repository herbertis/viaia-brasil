import type { IncomingMessage, ServerResponse } from 'node:http';
import { handleViaIAApiRequest } from '../server/router.ts';

/**
 * Vercel Serverless Function catch-all handler (`/api/*`).
 * Reutiliza integralmente o router Node da ViaIA para funcionar na nuvem
 * com zero custo no plano gratuito da Vercel.
 */
export default async function handler(
  req: IncomingMessage & { body?: unknown },
  res: ServerResponse
): Promise<void> {
  // CORS seguro para acesso de qualquer navegador desktop/mobile
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Admin-Pin');

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  const handled = await handleViaIAApiRequest(req, res);
  if (!handled) {
    res.statusCode = 404;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: 'Rota API não encontrada.' }));
  }
}
