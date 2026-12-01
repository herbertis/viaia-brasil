import { EventEmitter } from 'node:events';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { handleViaIAApiRequest } from '../server/router.ts';

interface CloudflareAiBinding {
  run(
    model: string,
    inputs: {
      messages?: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
      max_tokens?: number;
      temperature?: number;
    }
  ): Promise<{ response?: string; choices?: Array<{ message?: { content?: string } }> }>;
}

interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
  AI?: CloudflareAiBinding;
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
  GROQ_API_KEY?: string;
  GROQ_MODEL?: string;
  SERPAPI_API_KEY?: string;
  SEARCHAPI_API_KEY?: string;
  TRAVELPAYOUTS_API_TOKEN?: string;
  VIAIA_ADMIN_PIN?: string;
}

const g = globalThis as unknown as {
  __VIAIA_CF_AI__?: (
    systemPrompt: string,
    userPrompt: string
  ) => Promise<{ text: string; model: string }>;
};

function syncEnv(env: Env): void {
  if (typeof process !== 'undefined' && process.env) {
    process.env.CLOUDFLARE_WORKER = '1';
    const keys = [
      'GEMINI_API_KEY',
      'GEMINI_MODEL',
      'GROQ_API_KEY',
      'GROQ_MODEL',
      'SERPAPI_API_KEY',
      'SEARCHAPI_API_KEY',
      'TRAVELPAYOUTS_API_TOKEN',
      'VIAIA_ADMIN_PIN',
    ] as const;
    for (const k of keys) {
      const val = env[k];
      if (typeof val === 'string' && val && !process.env[k]) {
        process.env[k] = val;
      }
    }
  }

  if (env.AI) {
    const aiBinding = env.AI;
    g.__VIAIA_CF_AI__ = async (systemPrompt: string, userPrompt: string) => {
      const model = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
      const out = await aiBinding.run(model, {
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        max_tokens: 1100,
        temperature: 0.55,
      });
      const text =
        (typeof out?.response === 'string' ? out.response : '') ||
        out?.choices?.[0]?.message?.content ||
        '';
      if (!text) throw new Error('Workers AI retornou resposta vazia.');
      return { text, model };
    };
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const parsedUrl = new URL(request.url);

    // Rotas da API ViaIA (/api/*)
    if (parsedUrl.pathname.startsWith('/api/')) {
      syncEnv(env);

      const pathWithQuery = `${parsedUrl.pathname}${parsedUrl.search}`;
      const rawBody =
        request.method !== 'GET' && request.method !== 'HEAD' ? await request.text() : undefined;

      const headersRecord: Record<string, string> = {};
      request.headers.forEach((value, key) => {
        headersRecord[key.toLowerCase()] = value;
      });

      const fakeReq = Object.assign(new EventEmitter(), {
        method: request.method,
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
        end(chunk?: string | Uint8Array) {
          if (chunk !== undefined) {
            responseBody +=
              typeof chunk === 'string' ? chunk : new TextDecoder().decode(chunk);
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
    }

    // Demais rotas: Static Assets (SPA React/Vite com index.html + fotos + JS/CSS)
    return env.ASSETS.fetch(request);
  },
};
