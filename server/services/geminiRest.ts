/**
 * Cliente REST ultraleve (zero dependências Node pesadas) para Google Gemini API
 * e Netlify AI Gateway — 100% compatível com Node.js, Netlify Functions e Cloudflare Workers.
 */
export async function generateGeminiContent(params: {
  apiKey: string;
  model: string;
  contents: string;
  systemInstruction?: string;
  temperature?: number;
  maxOutputTokens?: number;
  responseMimeType?: string;
  useGoogleSearch?: boolean;
}): Promise<{ text: string; model: string }> {
  const usingNetlifyGateway =
    typeof process !== 'undefined' &&
    Boolean(process.env?.GOOGLE_GEMINI_BASE_URL) &&
    params.apiKey === (process.env?.GEMINI_API_KEY || '').trim();

  const baseUrl = (
    usingNetlifyGateway && process.env?.GOOGLE_GEMINI_BASE_URL
      ? process.env.GOOGLE_GEMINI_BASE_URL
      : 'https://generativelanguage.googleapis.com'
  ).replace(/\/+$/, '');

  const effectiveModel =
    usingNetlifyGateway &&
    (params.model === 'gemini-2.5-flash' ||
      params.model === 'gemini-3.8-flash' ||
      params.model === 'gemini-flash-lite-latest')
      ? 'gemini-3.1-flash-lite'
      : params.model === 'gemini-2.5-flash'
        ? 'gemini-3.8-flash'
        : params.model;

  const url = `${baseUrl}/v1beta/models/${encodeURIComponent(effectiveModel)}:generateContent`;

  const body: Record<string, unknown> = {
    contents: [{ role: 'user', parts: [{ text: params.contents }] }],
    generationConfig: {
      temperature: params.temperature ?? 0.4,
      maxOutputTokens: params.maxOutputTokens ?? 1000,
      ...(params.responseMimeType && !params.useGoogleSearch
        ? { responseMimeType: params.responseMimeType }
        : {}),
    },
  };

  if (params.systemInstruction) {
    body.systemInstruction = { parts: [{ text: params.systemInstruction }] };
  }
  if (params.useGoogleSearch) {
    body.tools = [{ googleSearch: {} }];
  }

  const resp = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': params.apiKey,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(14000),
  });

  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    throw new Error(`Gemini HTTP ${resp.status}: ${errText.slice(0, 180)}`);
  }

  const data = (await resp.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };

  const text = (data.candidates?.[0]?.content?.parts || [])
    .map((p) => p.text || '')
    .join('')
    .trim();

  if (!text) throw new Error('Gemini retornou resposta vazia.');
  return { text, model: effectiveModel };
}
