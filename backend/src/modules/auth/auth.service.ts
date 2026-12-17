import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { hash, verify } from '@node-rs/argon2';
import { Db } from '../../platform/db';
import { Audit } from '../../platform/audit';
import { COOKIE, ABSOLUTE_HOURS, Principal, csrfFor, newToken, roleOut, sha256 } from '../../platform/auth';
import { BadRequest, Conflict, NotFound, TooMany, Unauthorized, Unprocessable } from '../../platform/errors';

const WINDOW_MS = 15 * 60_000, MAX_PER_ACCOUNT = 5, MAX_PER_IP = 30;
// shortcut: giới hạn đăng nhập lưu trong bộ nhớ 1 tiến trình; nhiều instance thì chuyển sang Redis/CSDL.
const fails = new Map<string, number[]>();
function recent(key: string) { const now = Date.now(); const a = (fails.get(key) ?? []).filter(t => now - t < WINDOW_MS); fails.set(key, a); return a; }
export const resetRateLimit = () => fails.clear();
let dummy: Promise<string> | undefined;

@Injectable()
export class AuthService {
  constructor(private db: Db, private audit: Audit) {}
  static cookieOpts() {
    return { httpOnly: true, sameSite: 'strict' as const, secure: process.env.COOKIE_SECURE ? process.env.COOKIE_SECURE === 'true' : process.env.NODE_ENV === 'production', path: '/', maxAge: ABSOLUTE_HOURS * 3600_000 };
  }
  async login(loginName: string, password: string, ip: string) {
    const k1 = `a|${ip}|${loginName.toLowerCase()}`, k2 = `i|${ip}`;
    if (recent(k1).length >= MAX_PER_ACCOUNT || recent(k2).length >= MAX_PER_IP) throw new TooMany();
    dummy ??= hash('khong-ton-tai-' + randomUUID());
    const acc = (await this.db.query(`SELECT id,role,password_hash,status FROM taikhoan WHERE lower(login_name)=lower($1)`, [loginName]))[0];
    // luôn băm một lần dù tài khoản không tồn tại để thời gian xấp xỉ nhau
    const ok = await verify(acc?.password_hash ?? await dummy, password).catch(() => false);
    if (!acc || !ok || acc.status !== 'hoat_dong') {
      fails.set(k1, [...recent(k1), Date.now()]); fails.set(k2, [...recent(k2), Date.now()]);
      await this.db.tx(c => this.audit.log(c, null, { action: 'auth.dang_nhap_that_bai', entity: 'taikhoan', entityId: acc?.id ?? 0, after: { ip } })).catch(() => undefined);
      throw new Unauthorized('Tên đăng nhập hoặc mật khẩu không đúng');
    }
    fails.delete(k1);
    const token = newToken(), csrf = csrfFor(token);
    await this.db.tx(async c => {
      await c.query(`INSERT INTO phien(account_id,token_hash,csrf_hash,absolute_expires_at) VALUES($1,$2,$3, now() + interval '${ABSOLUTE_HOURS} hours')`, [acc.id, sha256(token), sha256(csrf)]);
      await c.query(`UPDATE taikhoan SET version=version+1, last_login_at=now() WHERE id=$1`, [acc.id]);
      await this.audit.log(c, null, { action: 'auth.dang_nhap', entity: 'taikhoan', entityId: acc.id, actorAccountId: acc.id });
    });
    return { token, csrf };
  }
  async me(p: Principal, csrfToken: string) {
    const t = (await this.db.query(`SELECT login_name,must_change_password FROM taikhoan WHERE id=$1`, [p.accountId]))[0];
    const hs = p.role === 'OWNER'
      ? (await this.db.query(`SELECT full_name,phone FROM chutro WHERE id=$1`, [p.ownerId]))[0]
      : (await this.db.query(`SELECT full_name,phone FROM nguoithue WHERE id=$1`, [p.tenantId]))[0];
    return { user: { id: p.accountId, login_name: t.login_name, role: p.role, owner_id: p.ownerId, tenant_id: p.tenantId, display_name: hs?.full_name ?? t.login_name, phone: hs?.phone ?? null, must_change_password: t.must_change_password }, csrfToken };
  }
  async logout(p: Principal) {
    await this.db.query(`UPDATE phien SET revoked_at=now(), revoked_reason='dang_xuat' WHERE id=$1 AND revoked_at IS NULL`, [p.sessionId]);
  }
  async changePassword(p: Principal, cur: string, next: string) {
    const acc = (await this.db.query(`SELECT password_hash FROM taikhoan WHERE id=$1`, [p.accountId]))[0];
    if (!(await verify(acc.password_hash, cur).catch(() => false))) throw new Unprocessable('WRONG_PASSWORD', 'Mật khẩu hiện tại không đúng', 'current_password');
    if (next === cur) throw new Unprocessable('SAME_PASSWORD', 'Mật khẩu mới phải khác mật khẩu cũ', 'new_password');
    const h = await hash(next);
    await this.db.tx(async c => {
      await c.query(`UPDATE taikhoan SET version=version+1, password_hash=$1, must_change_password=false, password_changed_at=now() WHERE id=$2`, [h, p.accountId]);
      await c.query(`UPDATE phien SET revoked_at=now(), revoked_reason='doi_mat_khau' WHERE account_id=$1 AND id<>$2 AND revoked_at IS NULL`, [p.accountId, p.sessionId]);
      await this.audit.log(c, p, { action: 'auth.doi_mat_khau', entity: 'taikhoan', entityId: p.accountId });
    });
  }
  /** Mã mời lưu băm sha256(utf8 của mã) trong lienket_taikhoan.invite_code_hash. */
  async acceptInvite(code: string, loginName: string, password: string, ip: string) {
    const k = `inv|${ip}`;
    if (recent(k).length >= 10) throw new TooMany();
    const link = (await this.db.query(`SELECT id,owner_id FROM lienket_taikhoan WHERE invite_code_hash=$1 AND status='da_moi' AND invite_expires_at > now()`, [sha256(code.trim().toUpperCase())]))[0];
    if (!link) { fails.set(k, [...recent(k), Date.now()]); throw new NotFound('Mã mời không hợp lệ hoặc đã hết hạn'); }
    const h = await hash(password);
    await this.db.tx(async c => {
      const acc = await c.one(`INSERT INTO taikhoan(role,login_name,password_hash) VALUES('nguoi_thue',$1,$2) RETURNING id`, [loginName, h]);
      await c.query(`UPDATE lienket_taikhoan SET version=version+1, account_id=$1, status='cho_xac_nhan', accepted_at=now(), invite_code_hash=NULL, invite_expires_at=NULL WHERE id=$2`, [acc.id, link.id]);
      await this.audit.log(c, null, { action: 'lienket.nhan_loi_moi', entity: 'lienket_taikhoan', entityId: link.id, ownerId: link.owner_id, actorAccountId: acc.id });
    }).catch(e => { if (e?.code === '23505') throw new Conflict('LOGIN_NAME_TAKEN', 'Tên đăng nhập đã tồn tại'); throw e; });
    return { status: 'cho_xac_nhan' };
  }
}
export { COOKIE, roleOut, BadRequest };
