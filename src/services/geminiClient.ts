import { GeminiChatMessage } from '../types';

export async function sendGeminiChatMessage(params: {
  apiKey: string;
  model: 'gemini-2.5-flash' | 'gemini-2.5-pro';
  history: GeminiChatMessage[];
  userText: string;
  systemContext?: string;
}): Promise<string> {
  const key = params.apiKey.trim();
  if (!key) {
    throw new Error('Please add your free Gemini API key in Settings to chat directly inside Duet Scribe.');
  }

  const contents = [
    ...params.history.slice(-16).map((m) => ({
      role: m.role,
      parts: [{ text: m.text }],
    })),
    {
      role: 'user',
      parts: [{ text: params.userText }],
    },
  ];

  const baseInstruction =
    'You are Gemini running inside Duet Scribe, a calm tablet work and reading OS on a Chromebook Duet. Give clear, concise, well-structured answers suitable for reading on a tablet screen.';

  const systemText = params.systemContext
    ? `${baseInstruction}\n\nAdditional context provided by the user's workspace:\n${params.systemContext}`
    : baseInstruction;

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    params.model
  )}:generateContent`;

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': key,
    },
    body: JSON.stringify({
      system_instruction: {
        parts: [{ text: systemText }],
      },
      contents,
    }),
  });

  if (!res.ok) {
    let detail = `Gemini API error (${res.status})`;
    try {
      const errJson = (await res.json()) as { error?: { message?: string } };
      if (errJson?.error?.message) detail = errJson.error.message;
    } catch {
      // Ignore parse error
    }
    throw new Error(detail);
  }

  const data = (await res.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };

  const reply = data.candidates?.[0]?.content?.parts
    ?.map((p) => p.text || '')
    .join('')
    .trim();

  if (!reply) {
    throw new Error('Gemini returned an empty response. Please try again.');
  }

  return reply;
}
