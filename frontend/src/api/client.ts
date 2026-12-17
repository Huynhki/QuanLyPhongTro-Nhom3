export class ApiError extends Error {
  status: number; code: string; errors: { field: string; message: string }[]; requestId?: string;
  constructor(status: number, b: any) {
    super(b?.message || `Lỗi ${status}`);
    this.status = status; this.code = b?.code || 'ERROR'; this.errors = b?.errors || []; this.requestId = b?.requestId;
  }
}
const BASE = '/api/v1';
let csrf = '';
export const setCsrf = (t: string) => { csrf = t; };
export const newKey = () => (crypto as any).randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`;

async function req<T>(method: string, path: string, body?: any, opt?: { idempotencyKey?: string }): Promise<T> {
  const headers: Record<string, string> = {};
  const isForm = typeof FormData !== 'undefined' && body instanceof FormData;
  if (body !== undefined && !isForm) headers['Content-Type'] = 'application/json';
  if (method !== 'GET' && csrf) headers['X-CSRF-Token'] = csrf;
  if (opt?.idempotencyKey) headers['Idempotency-Key'] = opt.idempotencyKey;
  const res = await fetch(BASE + path, {
    method, headers, credentials: 'include',
    body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
  });
  const text = await res.text();
  let data: any = undefined;
  if (text) { try { data = JSON.parse(text); } catch { data = { message: text }; } }
  if (!res.ok) {
    if (res.status === 401 && !path.startsWith('/auth/login') && !path.startsWith('/auth/me')) {
      const here = location.pathname + location.search;
      if (!location.pathname.startsWith('/login')) location.assign('/login?next=' + encodeURIComponent(here));
    }
    throw new ApiError(res.status, data);
  }
  return data as T;
}
export const api = {
  get: <T = any>(p: string) => req<T>('GET', p),
  post: <T = any>(p: string, b?: any, o?: { idempotencyKey?: string }) => req<T>('POST', p, b ?? {}, o),
  patch: <T = any>(p: string, b?: any, o?: { idempotencyKey?: string }) => req<T>('PATCH', p, b ?? {}, o),
  upload: <T = any>(p: string, f: FormData) => req<T>('POST', p, f),
};
/** Lấy hết các trang: dùng cho ô chọn và sơ đồ, vì máy chủ trả tối đa 100 mục mỗi trang. */
export async function getAll<T = any>(path: string, params: Record<string, any> = {}): Promise<{ items: T[]; total: number }> {
  const items: T[] = [];
  for (let page = 1; ; page++) {
    const r = await api.get<{ items: T[]; total: number }>(path + qs({ ...params, page, size: 100 }));
    items.push(...r.items);
    if (!r.items.length || items.length >= r.total) return { items, total: r.total };
  }
}
export interface Me { user: { id: number; login_name: string; role: 'OWNER' | 'TENANT'; owner_id: number; tenant_id: number | null; display_name: string; phone: string | null; must_change_password: boolean }; csrfToken: string }
export async function fetchMe(): Promise<Me> { const m = await api.get<Me>('/auth/me'); setCsrf(m.csrfToken); return m; }
export function qs(o: Record<string, any>) {
  const p = new URLSearchParams();
  Object.entries(o).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '') p.set(k, String(v)); });
  const s = p.toString(); return s ? '?' + s : '';
}
