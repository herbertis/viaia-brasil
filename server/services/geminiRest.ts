/**
 * Cliente REST ultraleve (zero dependências Node pesadas) para Google Gemini API —
 * 100% compatível com Node.js e Cloudflare Workers.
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
  const customBaseUrl =
    typeof process !== 'undefined' ? (process.env?.GOOGLE_GEMINI_BASE_URL || '').trim() : '';

  const baseUrl = (customBaseUrl || 'https://generativelanguage.googleapis.com').replace(
    /\/+$/,
    ''
  );

  const effectiveModel =
    params.model === 'gemini-2.5-flash' ? 'gemini-3.8-flash' : params.model;

  const url = `${baseUrl}/v1beta/models/${encodeURIComponent(effectiveModel)}:generateContent`;

  const baseGenConfig: Record<string, unknown> = {
    temperature: params.temperature ?? 0.4,
    maxOutputTokens: params.maxOutputTokens ?? 800,
    ...(params.responseMimeType && !params.useGoogleSearch
      ? { responseMimeType: params.responseMimeType }
      : {}),
  };

  const makePayload = (disableThinking: boolean): Record<string, unknown> => {
    const payload: Record<string, unknown> = {
      contents: [{ role: 'user', parts: [{ text: params.contents }] }],
      generationConfig: disableThinking
        ? { ...baseGenConfig, thinkingConfig: { thinkingBudget: 0 } }
        : baseGenConfig,
    };
    if (params.systemInstruction) {
      payload.systemInstruction = { parts: [{ text: params.systemInstruction }] };
    }
    if (params.useGoogleSearch) {
      payload.tools = [{ googleSearch: {} }];
    }
    return payload;
  };

  // Desliga thinking tokens extras nos modelos Flash para resposta sub-2s em chat interativo
  let resp = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': params.apiKey,
    },
    body: JSON.stringify(makePayload(true)),
    signal: AbortSignal.timeout(7000),
  });

  if (!resp.ok && resp.status === 400) {
    const errText = await resp.text().catch(() => '');
    if (/thinking/i.test(errText)) {
      resp = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': params.apiKey,
        },
        body: JSON.stringify(makePayload(false)),
        signal: AbortSignal.timeout(8000),
      });
    } else {
      throw new Error(`Gemini HTTP 400: ${errText.slice(0, 180)}`);
    }
  }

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
