// chrome.mimeHandler (Chrome 151) : l'extension reçoit les PDF à la place du lecteur intégré.
// https://developer.chrome.com/docs/extensions/reference/api/mimeHandler

interface StreamInfo {
  originalUrl: string;
  streamUrl: string;
  responseHeaders: Record<string, string>;
}

interface MimeHandler {
  getStreamInfo(): Promise<StreamInfo>;
  abortAndFallbackToNativeHandler(): Promise<void>;
  getMimeHandlerOptions(type: string): Promise<{ enabled?: boolean }>;
  setMimeHandlerOptions(type: string, options: { enabled: boolean }): Promise<void>;
}

export const mimeHandler = (chrome as unknown as { mimeHandler?: MimeHandler }).mimeHandler;

export interface OpenedPdf {
  name: string;
  data: ArrayBuffer;
}

export async function openPdf(): Promise<OpenedPdf> {
  if (!mimeHandler) throw new Error('Cette version de Chrome est trop ancienne : il faut Chrome 151 ou plus récent.');
  const info = await mimeHandler.getStreamInfo();
  const response = await fetch(info.streamUrl);
  if (!response.ok) throw new Error('Le PDF n’a pas pu être lu.');
  return { name: nameOf(info), data: await response.arrayBuffer() };
}

export function nameOf({ originalUrl, responseHeaders }: Pick<StreamInfo, 'originalUrl' | 'responseHeaders'>): string {
  const header = Object.entries(responseHeaders ?? {}).find(([k]) => k.toLowerCase() === 'content-disposition')?.[1] ?? '';
  const encoded = /filename\*=(?:UTF-8'')([^;]+)/i.exec(header)?.[1];
  const plain = /filename="?([^";]+)"?/i.exec(header)?.[1];
  const last = new URL(originalUrl).pathname.split('/').filter(Boolean).at(-1);
  const name = decode(encoded ?? '') || plain?.trim() || decode(last ?? '') || 'document';
  return /\.pdf$/i.test(name) ? name : `${name}.pdf`;
}

function decode(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}
