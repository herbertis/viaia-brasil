import { EventEmitter } from 'node:events';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { handleViaIAApiRequest } from '../../server/router.ts';

declare const Netlify:
  | {
      env?: {
        get(key: string): string | undefined;
      };
    }
  | undefined;

const ENV_KEYS = [
  'GEMINI_API_KEY',
  'GEMINI_MODEL',
  'GOOGLE_GEMINI_BASE_URL',
  'GROQ_API_KEY',
  'GROQ_MODEL',
  'SERPAPI_API_KEY',
  'SEARCHAPI_API_KEY',
  'TRAVELPAYOUTS_API_TOKEN',
  'VIAIA_ADMIN_PIN',
] as const;

function syncNetlifyEnvToProcess(): void {
  if (typeof Netlify === 'undefined' || !Netlify?.env?.get) return;
  for (const key of ENV_KEYS) {
    const val = Netlify.env.get(key);
    if (val !== undefined && !process.env[key]) {
      process.env[key] = val;
    }
  }
}

export default async (req: Request): Promise<Response> => {
  syncNetlifyEnvToProcess();

  const parsedUrl = new URL(req.url);
  const pathWithQuery = `${parsedUrl.pathname}${parsedUrl.search}`;

  const rawBody =
    req.method !== 'GET' && req.method !== 'HEAD' ? await req.text() : undefined;

  const headersRecord: Record<string, string> = {};
  req.headers.forEach((value, key) => {
    headersRecord[key.toLowerCase()] = value;
  });

  const fakeReq = Object.assign(new EventEmitter(), {
    method: req.method,
    url: pathWithQuery,
    headers: headersRecord,
    body: rawBody,
  }) as unknown as IncomingMessage & { body?: unknown };

  let statusCode = 200;
  const responseHeaders = new Headers();
  let responseBody = '';

  const fakeRes = {
    get statusCode() {
      return statusCode;
    },
    set statusCode(code: number) {
      statusCode = code;
    },
    setHeader(name: string, value: string | number | readonly string[]) {
      if (Array.isArray(value)) {
        responseHeaders.set(name, value.join(', '));
      } else {
        responseHeaders.set(name, String(value));
      }
    },
    end(chunk?: string | Buffer) {
      if (chunk !== undefined) {
        responseBody += typeof chunk === 'string' ? chunk : chunk.toString('utf-8');
      }
    },
  } as unknown as ServerResponse;

  const handled = await handleViaIAApiRequest(fakeReq, fakeRes);
  if (!handled) {
    return Response.json(
      { error: 'Endpoint não encontrado na API ViaIA.' },
      { status: 404 }
    );
  }

  return new Response(responseBody, {
    status: statusCode,
    headers: responseHeaders,
  });
};

export const config = {
  path: '/api/*',
};
