// Gọi API. Người vào bằng link gửi kèm mã người đã chọn qua header X-Actor.
export class ApiError extends Error {
  constructor(public status: number, message: string, public data: any) { super(message); }
}

let actorId: number | null = null;
export const setActor = (id: number | null) => { actorId = id; };

export async function api<T = any>(method: string, path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (actorId) headers['X-Actor'] = String(actorId);
  const res = await fetch('/api' + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), credentials: 'same-origin' });
  const data = (res.headers.get('content-type') || '').includes('json') ? await res.json() : null;
  if (!res.ok) throw new ApiError(res.status, data?.error || 'Có lỗi xảy ra, hãy thử lại', data);
  return data as T;
}
