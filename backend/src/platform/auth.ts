import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { CanActivate, createParamDecorator, ExecutionContext, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Db } from './db';
import { Forbidden, Unauthorized } from './errors';

export interface Principal { accountId: number; role: 'OWNER' | 'TENANT'; ownerId: number; tenantId: number | null; sessionId: number }
export const COOKIE = 'sid';
export const IDLE_MIN = 30, ABSOLUTE_HOURS = 12;
export const Roles = (...r: ('OWNER' | 'TENANT')[]) => SetMetadata('roles', r);
export const Public = () => SetMetadata('public', true);
export const Me = createParamDecorator((_d, ctx: ExecutionContext) => ctx.switchToHttp().getRequest().principal as Principal);
export const sha256 = (s: string) => createHash('sha256').update(s).digest();
if (process.env.NODE_ENV === 'production' && !process.env.SESSION_SECRET) throw new Error('Thiếu SESSION_SECRET ở môi trường production');
const SECRET = process.env.SESSION_SECRET ?? 'dev-only-<DAT_SESSION_SECRET>';
export const newToken = () => randomBytes(32).toString('base64url');
export const csrfFor = (token: string) => createHmac('sha256', SECRET).update(token).digest('base64url');
export const roleOut = (r: string): 'OWNER' | 'TENANT' => (r === 'chu_tro' ? 'OWNER' : 'TENANT');

export function allowedOrigins(): string[] {
  const list = (process.env.ALLOWED_ORIGINS ?? 'http://localhost:5173,http://localhost:3000').split(',').map(s => s.trim()).filter(Boolean);
  // Render tự đặt RENDER_EXTERNAL_URL = địa chỉ https của service (giao diện và API chung một địa chỉ)
  if (process.env.RENDER_EXTERNAL_URL) list.push(process.env.RENDER_EXTERNAL_URL.replace(/\/$/, ''));
  return list;
}

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private db: Db, private ref: Reflector) {}
  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest();
    const targets = [ctx.getHandler(), ctx.getClass()];
    const isPublic = this.ref.getAllAndOverride<boolean>('public', targets);
    const roles = this.ref.getAllAndOverride<string[]>('roles', targets);
    const unsafe = !['GET', 'HEAD', 'OPTIONS'].includes(req.method);
    // Kiểm Origin cho mọi yêu cầu ghi (kể cả route công khai)
    if (unsafe && req.headers.origin && !allowedOrigins().includes(req.headers.origin)) throw new Forbidden('Origin không được phép');
    if (isPublic) return true;
    if (!roles?.length) throw new Forbidden(); // mặc định từ chối
    const token: string | undefined = req.cookies?.[COOKIE];
    if (!token) throw new Unauthorized();
    const s = (await this.db.query(
      `SELECT p.id,p.csrf_hash,p.account_id,t.role,t.must_change_password FROM phien p JOIN taikhoan t ON t.id=p.account_id
       WHERE p.token_hash=$1 AND p.revoked_at IS NULL AND t.status='hoat_dong'
         AND p.last_used_at > now() - interval '${IDLE_MIN} minutes' AND p.absolute_expires_at > now()`, [sha256(token)]))[0];
    if (!s) throw new Unauthorized();
    if (unsafe) {
      const h = Buffer.from(String(req.headers['x-csrf-token'] ?? ''));
      const want = Buffer.from(csrfFor(token));
      if (h.length !== want.length || !timingSafeEqual(h, want)) throw new Forbidden('CSRF token không hợp lệ');
    }
    const role = roleOut(s.role);
    let ownerId: number | null = null, tenantId: number | null = null;
    if (role === 'OWNER') ownerId = (await this.db.query(`SELECT id FROM chutro WHERE account_id=$1`, [s.account_id]))[0]?.id ?? null;
    else { const l = (await this.db.query(`SELECT owner_id,tenant_id FROM lienket_taikhoan WHERE account_id=$1 AND status='da_xac_nhan'`, [s.account_id]))[0]; ownerId = l?.owner_id ?? null; tenantId = l?.tenant_id ?? null; }
    if (ownerId == null) throw new Forbidden('Tài khoản chưa gắn với chủ trọ');
    if (!roles.includes(role)) throw new Forbidden();
    await this.db.query(`UPDATE phien SET last_used_at=now() WHERE id=$1`, [s.id]);
    req.principal = { accountId: s.account_id, role, ownerId, tenantId, sessionId: s.id } as Principal;
    req.mustChange = s.must_change_password;
    req.sessionToken = token;
    return true;
  }
}
