import type { ThinkingLevel } from '@google/genai';

/** Drops whitespace and the invisible characters that copying from a web page or chat sometimes adds. */
export const cleanKey = (s: string) => s.replace(/[\s\u200B-\u200D\u2060\uFEFF]/g, '');

/** Gemini API keys are either the classic "AIza" + 35 characters or the newer "AQ." format, whose length and alphabet vary. */
export const looksLikeKey = (s: string) => /^(AIza[\w-]{35}|AQ\.\S{20,})$/.test(cleanKey(s));

/** Kept outside AppData so it never ends up in an exported backup file. */
const KEY_STORAGE = 'bnaa:gemini-key';
const MODEL = 'gemini-3.5-flash-lite';
/** Where people create a free Gemini API key. */
export const KEY_URL = 'https://aistudio.google.com/apikey';
const MAX_IMAGE_SIDE = 2000;
const MAX_PDF_BYTES = 15 * 1024 * 1024;

export const getApiKey = (): string => {
  try {
    return localStorage.getItem(KEY_STORAGE) ?? '';
  } catch {
    return '';
  }
};

export const setApiKey = (key: string) => {
  try {
    if (key) localStorage.setItem(KEY_STORAGE, key);
    else localStorage.removeItem(KEY_STORAGE);
  } catch (e) {
    console.error(e);
  }
};

export type ScanErrorCode = 'noKey' | 'badKey' | 'rateLimit' | 'refused' | 'unreadable' | 'tooLarge' | 'network' | 'other';

export class ScanError extends Error {
  constructor(
    public code: ScanErrorCode,
    message: string = code,
  ) {
    super(message);
  }
}

export type Part = { inlineData: { mimeType: 'image/jpeg' | 'application/pdf'; data: string } };

const toBase64 = (buf: ArrayBuffer): string => {
  const bytes = new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};

/** Phone photos are often 4000px+; shrink them to a size that is still easy to read and quick to upload. */
async function imageToJpeg(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const k = Math.min(1, MAX_IMAGE_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * k);
  canvas.height = Math.round(bitmap.height * k);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new ScanError('other', 'canvas unavailable');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL('image/jpeg', 0.85).split(',')[1];
}

export async function toPart(file: File): Promise<Part> {
  if (file.type === 'application/pdf') {
    if (file.size > MAX_PDF_BYTES) throw new ScanError('tooLarge');
    return { inlineData: { mimeType: 'application/pdf', data: toBase64(await file.arrayBuffer()) } };
  }
  return { inlineData: { mimeType: 'image/jpeg', data: await imageToJpeg(file) } };
}

/** Sends files plus instructions to Gemini and returns the JSON reply, mapping API failures to ScanErrors. */
export async function generateJson<T>(files: File[], text: string, schema: object, thinkingLevel?: `${ThinkingLevel}`): Promise<T> {
  const apiKey = getApiKey();
  if (!apiKey) throw new ScanError('noKey');
  const parts = await Promise.all(files.map(toPart));

  // Loaded on demand so the SDK is only downloaded by people who scan.
  const { GoogleGenAI, ApiError, FinishReason } = await import('@google/genai');
  const ai = new GoogleGenAI({ apiKey });

  let res;
  try {
    res = await ai.models.generateContent({
      model: MODEL,
      contents: [{ role: 'user', parts: [...parts, { text }] }],
      config: {
        responseMimeType: 'application/json',
        responseJsonSchema: schema,
        ...(thinkingLevel && { thinkingConfig: { thinkingLevel: thinkingLevel as ThinkingLevel } }),
      },
    });
  } catch (e) {
    if (e instanceof ApiError) {
      // An invalid key comes back as 400 API_KEY_INVALID rather than 401.
      if (e.status === 401 || e.status === 403 || /API.?KEY/i.test(e.message)) throw new ScanError('badKey', e.message);
      if (e.status === 429) throw new ScanError('rateLimit', e.message);
      throw new ScanError('other', e.message);
    }
    if (e instanceof TypeError) throw new ScanError('network', e.message);
    throw e;
  }

  const finish = res.candidates?.[0]?.finishReason;
  if (res.promptFeedback?.blockReason || finish === FinishReason.SAFETY) throw new ScanError('refused');
  if (finish === FinishReason.MAX_TOKENS) throw new ScanError('other', 'response was cut off');
  if (!res.text) throw new ScanError('other', 'empty response');
  return JSON.parse(res.text) as T;
}
