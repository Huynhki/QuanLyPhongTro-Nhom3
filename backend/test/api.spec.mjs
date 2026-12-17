// Bộ kiểm thử API thật (Node 22, fetch thuần). Chạy: node test/api.spec.mjs  (BASE_URL mặc định http://localhost:3000)
// Dữ liệu thử tạo mới mỗi lần với hậu tố ngẫu nhiên nên chạy lại được. Kết quả: _work/ketqua_api.json
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
// thư mục kết quả chỉ có ở máy phát triển: thiếu thì bỏ qua
const safeWrite = (f, ...a) => { try { writeFileSync(f, ...a); } catch (e) { if (e.code !== 'ENOENT') throw e; } };

const BASE = (process.env.BASE_URL || 'http://localhost:3000') + '/api/v1';
const OUT = resolve(dirname(fileURLToPath(import.meta.url)), '../../../_work/ketqua_api.json');
const SFX = Date.now().toString(36).slice(-6).toUpperCase();
const key = () => crypto.randomUUID();

class Client {
  constructor() { this.cookies = {}; this.csrf = null; }
  async req(method, path, body, { headers = {} } = {}) {
    const h = { ...headers };
    if (body !== undefined) h['content-type'] = 'application/json';
    const ck = Object.entries(this.cookies).map(([k, v]) => `${k}=${v}`).join('; ');
    if (ck) h.cookie = ck;
    if (this.csrf && method !== 'GET') h['x-csrf-token'] = this.csrf;
    const r = await fetch(BASE + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
    for (const c of r.headers.getSetCookie?.() ?? []) { const [kv] = c.split(';'); const i = kv.indexOf('='); this.cookies[kv.slice(0, i)] = kv.slice(i + 1); }
    codes.push(r.status);
    const text = await r.text(); let json; try { json = JSON.parse(text); } catch { json = text; }
    return { status: r.status, body: json };
  }
  async login(u, p = 'Demo@1234') {
    const r = await this.req('POST', '/auth/login', { login_name: u, password: p });
    if (r.status === 200 || r.status === 201) { const me = await this.req('GET', '/auth/me'); this.csrf = me.body?.csrfToken; }
    return r;
  }
}

const codes = [];
const results = []; const ctx = {};
class Skip extends Error {}
const skip = (m) => { throw new Skip(m); };
const eq = (a, b, m) => { if (a !== b) throw new Error(`${m ?? ''} mong ${JSON.stringify(b)}, thực tế ${JSON.stringify(a)}`); };
const oneOf = (a, arr, m) => { if (!arr.includes(a)) throw new Error(`${m ?? ''} mong một trong ${JSON.stringify(arr)}, thực tế ${JSON.stringify(a)}`); };
const short = (r) => `HTTP ${r.status} ${typeof r.body === 'string' ? r.body.slice(0, 120) : JSON.stringify(r.body).slice(0, 200)}`;
// route chưa tồn tại (Nest trả "Cannot METHOD /path") => chưa thực hiện được
const noRoute = (r) => r.status === 404 && /Cannot (GET|POST|PATCH|PUT|DELETE)/.test(JSON.stringify(r.body));
const need = (r) => { if (noRoute(r)) skip('Route chưa có trên máy chủ: ' + short(r)); return r; };

async function tc(id, ref, title, fn) {
  let st, actual = ''; codes.length = 0;
  try { actual = (await fn()) ?? ''; st = 'Đạt'; actual = (actual ? actual + '; ' : '') + 'HTTP ' + [...new Set(codes)].join('; '); }
  catch (e) {
    if (e instanceof Skip) { st = 'Chưa thực hiện'; actual = e.message; }
    else if (/fetch failed/.test(e.message)) { st = 'Chưa thực hiện'; actual = 'Không kết nối được máy chủ'; }
    else { st = 'Không đạt'; actual = e.message; }
  }
  results.push({ code: id, ref, title, status: st, actual });
  console.log(id, st, '-', String(actual).slice(0, 160));
}

const O = new Client(), T = new Client(), O2 = new Client(), ANON = new Client();
const today = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
const addDays = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
const idem = (k) => ({ headers: { 'idempotency-key': k ?? key() } });

// ---------- Xác thực / phân quyền ----------
await tc('TC-01', 'UC-01', 'Health check', async () => { eq((await ANON.req('GET', '/health')).status, 200); });
await tc('TC-02', 'UC-01', 'Đăng nhập chủ trọ đúng', async () => { const r = await O.login('chutro'); oneOf(r.status, [200, 201], short(r)); const me = await O.req('GET', '/auth/me'); eq(me.body?.user?.role, 'OWNER'); if (!O.csrf) throw new Error('thiếu csrfToken'); });
await tc('TC-03', 'UC-01', 'Đăng nhập sai mật khẩu -> 401', async () => { eq((await new Client().login('chutro', 'Sai@12345')).status, 401); });
await tc('TC-04', 'UC-01', 'Đăng nhập trường rỗng -> 400/422', async () => { oneOf((await new Client().req('POST', '/auth/login', { login_name: '', password: '' })).status, [400, 422]); });
await tc('TC-05', 'NFR bảo mật', 'Chưa đăng nhập gọi API nghiệp vụ -> 401', async () => { eq((await ANON.req('GET', '/rooms')).status, 401); });
await tc('TC-06', 'UC-01', 'Đăng nhập người thuê và chủ trọ 2', async () => { oneOf((await T.login('nguoithue')).status, [200, 201]); oneOf((await O2.login('chutro2')).status, [200, 201]); eq((await T.req('GET', '/auth/me')).body?.user?.role, 'TENANT'); });
await tc('TC-07', 'NFR bảo mật (CSRF)', 'POST thiếu X-CSRF-Token bị từ chối', async () => { const c = new Client(); c.cookies = { ...O.cookies }; oneOf((await c.req('POST', '/branches', { code: 'X' + SFX, name: 'x', address: 'x' })).status, [400, 401, 403]); });
await tc('TC-08', 'BR phân quyền', 'Người thuê POST /branches -> 403', async () => { eq((await T.req('POST', '/branches', { code: 'T' + SFX, name: 'x', address: 'x' })).status, 403); });

// ---------- Dãy trọ ----------
await tc('TC-10', 'UC-04', 'Tạo dãy trọ hợp lệ', async () => { const r = need(await O.req('POST', '/branches', { code: 'B' + SFX, name: 'Dãy thử ' + SFX, address: '1 Đường thử' })); eq(r.status, 201, short(r)); ctx.branch = r.body; });
await tc('TC-11', 'UC-04', 'Tạo dãy thiếu tên/địa chỉ -> 400/422', async () => { oneOf(need(await O.req('POST', '/branches', { code: 'B2' + SFX, name: '', address: '' })).status, [400, 422]); });
await tc('TC-12', 'UC-04', 'Mã dãy sai định dạng -> 400/422', async () => { oneOf(need(await O.req('POST', '/branches', { code: 'sai ma!!', name: 'n', address: 'a' })).status, [400, 422]); });
await tc('TC-13', 'UC-04/BR-15', 'Mã dãy trùng (không phân biệt hoa thường) -> 409/422', async () => { if (!ctx.branch) skip('thiếu dãy'); oneOf((await O.req('POST', '/branches', { code: ('B' + SFX).toLowerCase(), name: 'trùng', address: 'a' })).status, [409, 422]); });
await tc('TC-14', 'UC-04/DL-09', 'Sửa dãy sai version -> 409', async () => { if (!ctx.branch) skip('thiếu dãy'); eq((await O.req('PATCH', `/branches/${ctx.branch.id}`, { version: 999, name: 'đổi' })).status, 409); });
await tc('TC-15', 'UC-04', 'Sửa dãy đúng version', async () => { if (!ctx.branch) skip('thiếu dãy'); const r = await O.req('PATCH', `/branches/${ctx.branch.id}`, { version: ctx.branch.version, name: 'Dãy thử đổi ' + SFX }); eq(r.status, 200, short(r)); ctx.branch = r.body; });
await tc('TC-16', 'UC-04/BR-01', 'Chủ 2 xem dãy của chủ 1 -> 404', async () => { if (!ctx.branch) skip('thiếu dãy'); eq((await O2.req('GET', `/branches/${ctx.branch.id}`)).status, 404); });
await tc('TC-17', 'UC-04/BR-01', 'Chủ 2 sửa dãy của chủ 1 -> 404', async () => { if (!ctx.branch) skip('thiếu dãy'); eq((await O2.req('PATCH', `/branches/${ctx.branch.id}`, { version: ctx.branch.version, name: 'hack' })).status, 404); });

// ---------- Phòng ----------
const roomBody = (c) => ({ branch_id: ctx.branch?.id, code: c, area_m2: 20, list_price: 2800000, capacity: 3 });
await tc('TC-20', 'UC-05', 'Tạo phòng hợp lệ', async () => { if (!ctx.branch) skip('thiếu dãy'); const r = need(await O.req('POST', '/rooms', roomBody('P1' + SFX))); eq(r.status, 201, short(r)); ctx.room = r.body; });
await tc('TC-21', 'UC-05', 'Phòng trùng mã trong dãy -> 409/422', async () => { if (!ctx.room) skip('thiếu phòng'); oneOf((await O.req('POST', '/rooms', roomBody('P1' + SFX))).status, [409, 422]); });
await tc('TC-22', 'UC-05', 'Diện tích âm / sức chứa 0 -> 400/422', async () => { if (!ctx.branch) skip('thiếu dãy'); oneOf(need(await O.req('POST', '/rooms', { ...roomBody('P2' + SFX), area_m2: -1, capacity: 0 })).status, [400, 422]); });
await tc('TC-23', 'UC-05', 'Phòng mới có trạng thái VACANT', async () => { if (!ctx.room) skip('thiếu phòng'); const r = await O.req('GET', `/rooms/${ctx.room.id}`); eq(r.status, 200); eq(r.body.status, 'VACANT'); });
await tc('TC-24', 'UC-05/BR-01', 'Chủ 2 tạo phòng trong dãy chủ 1 -> 404/422/403', async () => { if (!ctx.branch) skip('thiếu dãy'); oneOf((await O2.req('POST', '/rooms', roomBody('P9' + SFX))).status, [404, 422, 403]); });
await tc('TC-25', 'UC-05', 'Danh sách phòng phân trang {items,total,page,size}', async () => { const r = need(await O.req('GET', '/rooms?page=1&size=5')); eq(r.status, 200); if (!Array.isArray(r.body.items) || typeof r.body.total !== 'number') throw new Error('sai định dạng ' + short(r)); });

// ---------- Người thuê ----------
const tenant = (n, extra = {}) => ({ full_name: `Người thuê ${n} ${SFX}`, phone: '09' + Math.floor(10000000 + Math.random() * 89999999), ...extra });
await tc('TC-30', 'UC-07', 'Tạo người thuê hợp lệ (x2)', async () => { const a = need(await O.req('POST', '/tenants', tenant('A'))); eq(a.status, 201, short(a)); const b = await O.req('POST', '/tenants', tenant('B')); eq(b.status, 201, short(b)); ctx.t1 = a.body; ctx.t2 = b.body; });
await tc('TC-31', 'UC-07', 'Họ tên rỗng -> 400/422', async () => { oneOf(need(await O.req('POST', '/tenants', { full_name: '', phone: '0900000000' })).status, [400, 422]); });
await tc('TC-32', 'UC-07', 'CCCD không đủ 12 số -> 400/422', async () => { oneOf(need(await O.req('POST', '/tenants', tenant('C', { id_type: 'cccd', id_number: '12345' }))).status, [400, 422]); });
await tc('TC-33', 'UC-07', 'Có loại giấy tờ nhưng số rỗng -> 400/422', async () => { oneOf(need(await O.req('POST', '/tenants', tenant('D', { id_type: 'cccd' }))).status, [400, 422]); });
await tc('TC-34', 'UC-07/BR-01', 'Chủ 2 xem người thuê chủ 1 -> 404', async () => { if (!ctx.t1) skip('thiếu NT'); eq((await O2.req('GET', `/tenants/${ctx.t1.id}`)).status, 404); });
await tc('TC-35', 'UC-07', 'Vai trò người thuê GET /tenants -> 403', async () => { eq(need(await T.req('GET', '/tenants')).status, 403); });

// ---------- Hợp đồng ----------
const cbody = (over = {}) => ({ room_id: ctx.room?.id, start_date: today, end_date: addDays(today, 365), period_anchor_day: 1, monthly_rent: 2800000, deposit_agreed: 3000000, payment_due_days: 5, members: [{ tenant_id: ctx.t1?.id, is_representative: true }], services: [], note: 'thử', ...over });
const cpost = (b) => O.req('POST', '/contracts', b);
await tc('TC-40', 'UC-08', 'Tạo hợp đồng hợp lệ', async () => { if (!ctx.room || !ctx.t1) skip('thiếu phòng/NT'); const r = need(await cpost(cbody())); eq(r.status, 201, short(r)); ctx.contract = r.body; });
await tc('TC-41', 'UC-08', 'Hợp đồng không có người đại diện -> 400/422', async () => { if (!ctx.room) skip('thiếu phòng'); oneOf(need(await cpost(cbody({ start_date: addDays(today, 800), end_date: addDays(today, 900), members: [{ tenant_id: ctx.t2?.id, is_representative: false }] }))).status, [400, 422]); });
await tc('TC-42', 'UC-08', 'Ngày kết thúc trước ngày bắt đầu -> 400/422', async () => { if (!ctx.room) skip('thiếu phòng'); oneOf(need(await cpost(cbody({ start_date: addDays(today, 10), end_date: today }))).status, [400, 422]); });
await tc('TC-43', 'UC-08/BR-04', 'Chồng lấn thời gian cùng phòng -> 409/422', async () => { if (!ctx.contract) skip('thiếu HĐ'); oneOf((await cpost(cbody({ members: [{ tenant_id: ctx.t2.id, is_representative: true }] }))).status, [409, 422]); });
await tc('TC-44', 'UC-08', 'Số thành viên vượt sức chứa -> 400/409/422', async () => { if (!ctx.room) skip('thiếu phòng'); const m = [ctx.t1, ctx.t2, ctx.t1, ctx.t2].map((t, i) => ({ tenant_id: t.id, is_representative: i === 0 })); oneOf(need(await cpost(cbody({ start_date: addDays(today, 1000), end_date: addDays(today, 1100), members: m }))).status, [400, 409, 422]); });
await tc('TC-45', 'UC-08/BR-01', 'Chủ 2 xem hợp đồng chủ 1 -> 404', async () => { if (!ctx.contract) skip('thiếu HĐ'); eq((await O2.req('GET', `/contracts/${ctx.contract.id}`)).status, 404); });
await tc('TC-46', 'UC-08', 'Chi tiết hợp đồng có terms[]/members[]', async () => { if (!ctx.contract) skip('thiếu HĐ'); const r = await O.req('GET', `/contracts/${ctx.contract.id}`); eq(r.status, 200); if (!Array.isArray(r.body.members) || !Array.isArray(r.body.terms)) throw new Error('thiếu members/terms'); });
await tc('TC-47', 'UC-08/UC-05', 'Phòng có HĐ hiệu lực -> OCCUPIED', async () => { if (!ctx.contract) skip('thiếu HĐ'); eq((await O.req('GET', `/rooms/${ctx.room.id}`)).body.status, 'OCCUPIED'); });
await tc('TC-48', 'UC-08/BR-01', 'Người thuê chưa liên kết xem HĐ này -> 404', async () => { if (!ctx.contract) skip('thiếu HĐ'); eq(need(await T.req('GET', `/my/contracts/${ctx.contract.id}`)).status, 404); });
await tc('TC-49', 'UC-09', 'Sửa HĐ sai version -> 409', async () => { if (!ctx.contract) skip('thiếu HĐ'); eq((await O.req('PATCH', `/contracts/${ctx.contract.id}`, { version: 999, note: 'x' })).status, 409); });
await tc('TC-50', 'UC-09', 'Gia hạn thiếu lý do -> 400/422', async () => { if (!ctx.contract) skip('thiếu HĐ'); oneOf((await O.req('POST', `/contracts/${ctx.contract.id}/renew`, { new_end_date: addDays(today, 700), reason: '', version: ctx.contract.version })).status, [400, 422]); });
await tc('TC-51', 'UC-09', 'Hủy HĐ thiếu lý do bị từ chối; có lý do thì hủy được (HĐ phụ)', async () => {
  if (!ctx.room) skip('thiếu phòng'); const c = need(await cpost(cbody({ start_date: addDays(today, 2000), end_date: addDays(today, 2100) }))); eq(c.status, 201, short(c));
  oneOf((await O.req('POST', `/contracts/${c.body.id}/cancel`, { reason: '', version: c.body.version })).status, [400, 422]);
  const r2 = await O.req('POST', `/contracts/${c.body.id}/cancel`, { reason: 'Nhập nhầm', version: c.body.version }); oneOf(r2.status, [200, 201], short(r2)); });

// ---------- Chỉ số, hóa đơn, thanh toán ----------
await tc('TC-60', 'UC-12', 'Kỳ thuê của HĐ', async () => { if (!ctx.contract) skip('thiếu HĐ'); const r = need(await O.req('GET', `/contracts/${ctx.contract.id}/periods`)); eq(r.status, 200); const l = Array.isArray(r.body) ? r.body : r.body.items; if (!l?.length) throw new Error('không có kỳ'); ctx.period = l[0]; });
const ps = () => ctx.period.period_start ?? ctx.period.start_date;
await tc('TC-61', 'UC-13', 'Xem trước hóa đơn', async () => { if (!ctx.period) skip('thiếu kỳ'); const r = need(await O.req('POST', '/invoices/preview', { contract_id: ctx.contract.id, period_start: ps() })); oneOf(r.status, [200, 201], short(r)); if (typeof r.body.total !== 'number') throw new Error('thiếu total'); });
await tc('TC-62', 'UC-13', 'Tạo hóa đơn nháp', async () => { if (!ctx.period) skip('thiếu kỳ'); const r = need(await O.req('POST', '/invoices', { contract_id: ctx.contract.id, period_start: ps() })); eq(r.status, 201, short(r)); ctx.inv = r.body; });
await tc('TC-63', 'UC-13/DL-03', 'Hóa đơn thứ hai cùng kỳ -> 409/422', async () => { if (!ctx.inv) skip('thiếu HĐơn'); oneOf((await O.req('POST', '/invoices', { contract_id: ctx.contract.id, period_start: ps() })).status, [409, 422]); });
await tc('TC-64', 'NFR idempotency', 'Phát hành thiếu Idempotency-Key -> 400', async () => { if (!ctx.inv) skip('thiếu HĐơn'); eq((await O.req('POST', `/invoices/${ctx.inv.id}/issue`, {})).status, 400); });
await tc('TC-65', 'UC-13', 'Người thuê không thấy hóa đơn nháp', async () => { if (!ctx.inv) skip('thiếu HĐơn'); oneOf((await T.req('GET', `/my/invoices/${ctx.inv.id}`)).status, [403, 404]); });
await tc('TC-66', 'UC-13/NFR idempotency', 'Phát hành; gửi lặp cùng key cho cùng phản hồi', async () => {
  if (!ctx.inv) skip('thiếu HĐơn'); const k = key(); const a = await O.req('POST', `/invoices/${ctx.inv.id}/issue`, {}, idem(k)); oneOf(a.status, [200, 201], short(a));
  const b = await O.req('POST', `/invoices/${ctx.inv.id}/issue`, {}, idem(k)); oneOf(b.status, [200, 201], short(b)); const st = (v) => JSON.stringify(v, Object.keys(v).sort()); eq(st(b.body), st(a.body), 'phản hồi lặp khác'); });
await tc('TC-67', 'UC-13', 'Phát hành lại khác key -> trả lại hóa đơn cũ hoặc 409 (kiến trúc Bảng 17)', async () => { if (!ctx.inv) skip('thiếu HĐơn'); const r = await O.req('POST', `/invoices/${ctx.inv.id}/issue`, {}, idem()); if (r.status !== 409) { oneOf(r.status, [200, 201], short(r)); eq(r.body.id, ctx.inv.id, 'hóa đơn khác'); } });
await tc('TC-68', 'UC-14', 'Thu tiền thiếu paid_on/method -> 400/422', async () => { if (!ctx.inv) skip('thiếu HĐơn'); oneOf((await O.req('POST', `/invoices/${ctx.inv.id}/payments`, {}, idem())).status, [400, 422]); });
await tc('TC-69', 'UC-14/NFR idempotency', 'Thu cùng key chỉ 1 khoản; khác key bị từ chối', async () => {
  if (!ctx.inv) skip('thiếu HĐơn'); const k = key(), b = { paid_on: today, method: 'tien_mat' };
  const a = await O.req('POST', `/invoices/${ctx.inv.id}/payments`, b, idem(k)); oneOf(a.status, [200, 201], short(a)); ctx.pay = a.body;
  const c = await O.req('POST', `/invoices/${ctx.inv.id}/payments`, b, idem(k)); oneOf(c.status, [200, 201], short(c)); eq(c.body.id, a.body.id, 'id khác');
  oneOf((await O.req('POST', `/invoices/${ctx.inv.id}/payments`, b, idem())).status, [409, 422], 'thu lần 2 khác key'); });
await tc('TC-70', 'UC-14', 'Hóa đơn sau thu có trạng thái PAID', async () => { if (!ctx.pay) skip('chưa thu'); eq((await O.req('GET', `/invoices/${ctx.inv.id}`)).body.status, 'PAID'); });
await tc('TC-71', 'UC-14', 'Hủy hóa đơn đã thu -> 409/422', async () => { if (!ctx.pay) skip('chưa thu'); oneOf((await O.req('POST', `/invoices/${ctx.inv.id}/cancel`, { reason: 'Thử hủy hóa đơn đã thu' })).status, [409, 422]); });
await tc('TC-72', 'UC-14', 'Đảo thu thiếu lý do -> 400/422', async () => { if (!ctx.pay) skip('chưa thu'); oneOf((await O.req('POST', `/payments/${ctx.pay.id}/reverse`, { reason: '' }, idem())).status, [400, 422]); });
await tc('TC-73', 'UC-14', 'Đảo thu hợp lệ -> HĐơn hết PAID; đảo lần 2 bị từ chối', async () => {
  if (!ctx.pay) skip('chưa thu'); const r = await O.req('POST', `/payments/${ctx.pay.id}/reverse`, { reason: 'Ghi nhầm' }, idem()); oneOf(r.status, [200, 201], short(r));
  if ((await O.req('GET', `/invoices/${ctx.inv.id}`)).body.status === 'PAID') throw new Error('vẫn PAID');
  oneOf((await O.req('POST', `/payments/${ctx.pay.id}/reverse`, { reason: 'lần 2' }, idem())).status, [409, 422]); });
await tc('TC-74', 'UC-14/BR-01', 'Chủ 2 đọc hóa đơn chủ 1 -> 404', async () => { if (!ctx.inv) skip('thiếu HĐơn'); eq((await O2.req('GET', `/invoices/${ctx.inv.id}`)).status, 404); });
await tc('TC-75', 'AT-02', 'Hóa đơn mẫu AT-02 (3.460.000) trong dữ liệu mẫu', async () => { const r = need(await O.req('GET', '/invoices?size=100')); eq(r.status, 200); if (!JSON.stringify(r.body).includes('3460000')) throw new Error('không thấy tổng 3460000'); });
await tc('TC-76', 'UC-12', 'Chỉ số cuối < chỉ số đầu -> 400/422', async () => { if (!ctx.contract) skip('thiếu HĐ'); const sv = need(await O.req('GET', '/services')); const l = sv.body.items ?? sv.body; if (!l?.length) skip('chưa có dịch vụ'); oneOf((await O.req('POST', '/meter-readings', { contract_id: ctx.contract.id, service_id: l[0].id, period_start: ctx.period ? ps() : today, start_reading: 100, end_reading: 50 })).status, [400, 422]); });

// ---------- Đồng thời ----------
await tc('TC-80', 'UC-08/NFR đồng thời', '5 yêu cầu song song tạo HĐ cùng phòng/kỳ: đúng 1 thành công', async () => {
  if (!ctx.branch || !ctx.t2) skip('thiếu dữ liệu'); const rm = need(await O.req('POST', '/rooms', roomBody('PC' + SFX))); eq(rm.status, 201, short(rm));
  const rs = await Promise.all([1, 2, 3, 4, 5].map(() => cpost(cbody({ room_id: rm.body.id, members: [{ tenant_id: ctx.t2.id, is_representative: true }] }))));
  eq(rs.filter((r) => r.status === 201).length, 1, 'mã trả về: ' + rs.map((r) => r.status).join(',')); });
await tc('TC-81', 'UC-04/DL-09', '2 PATCH song song cùng version: 1 thành công, 1 là 409', async () => {
  if (!ctx.branch) skip('thiếu dãy'); const cur = (await O.req('GET', `/branches/${ctx.branch.id}`)).body;
  const rs = await Promise.all(['a', 'b'].map((x) => O.req('PATCH', `/branches/${ctx.branch.id}`, { version: cur.version, note: x })));
  eq(rs.filter((r) => r.status === 200).length, 1, rs.map((r) => r.status).join(',')); eq(rs.filter((r) => r.status === 409).length, 1); });

// ---------- Kết thúc HĐ & quyết toán cọc ----------
await tc('TC-90', 'UC-10', 'Xem trước quyết toán', async () => { if (!ctx.contract) skip('thiếu HĐ'); eq(need(await O.req('GET', `/contracts/${ctx.contract.id}/settlement-preview?actual_end_date=${today}`)).status, 200); });
await tc('TC-91', 'UC-10', 'Kết thúc HĐ thiếu Idempotency-Key -> 400', async () => { if (!ctx.contract) skip('thiếu HĐ'); eq((await O.req('POST', `/contracts/${ctx.contract.id}/terminate`, { actual_end_date: today, damages: [], version: 1 })).status, 400); });
await tc('TC-92', 'UC-10', 'Ngày kết thúc thực tế trước ngày bắt đầu -> 400/409/422', async () => { if (!ctx.contract) skip('thiếu HĐ'); const cur = (await O.req('GET', `/contracts/${ctx.contract.id}`)).body; oneOf((await O.req('POST', `/contracts/${ctx.contract.id}/terminate`, { actual_end_date: addDays(today, -4000), damages: [], version: cur.version }, idem())).status, [400, 409, 422]); });
await tc('TC-93', 'UC-10/BR-13', 'Khấu trừ âm -> 400/422', async () => { if (!ctx.contract) skip('thiếu HĐ'); const cur = (await O.req('GET', `/contracts/${ctx.contract.id}`)).body; oneOf((await O.req('POST', `/contracts/${ctx.contract.id}/terminate`, { actual_end_date: today, damages: [{ amount: -5, reason: 'x' }], version: cur.version }, idem())).status, [400, 422]); });
await tc('TC-94', 'UC-10/BR-13', 'Kết thúc HĐ + quyết toán cọc; gửi lặp cùng key an toàn', async () => {
  if (!ctx.contract) skip('thiếu HĐ'); const cur = (await O.req('GET', `/contracts/${ctx.contract.id}`)).body; const k = key();
  const b = { actual_end_date: addDays(today, 1), damages: [{ amount: 100000, reason: 'Hỏng khóa' }], refund_method: 'tien_mat', version: cur.version };
  const r = await O.req('POST', `/contracts/${ctx.contract.id}/terminate`, b, idem(k)); oneOf(r.status, [200, 201], short(r));
  oneOf((await O.req('POST', `/contracts/${ctx.contract.id}/terminate`, b, idem(k))).status, [200, 201], 'gửi lặp');
  const s = (await O.req('GET', `/contracts/${ctx.contract.id}`)).body.status; if (!['ENDED', 'EXPIRED'].includes(s)) throw new Error('trạng thái HĐ: ' + s); ctx.ended = true; return 'HĐ ' + s; });
await tc('TC-95', 'UC-10', 'Sau kết thúc: HĐ không sửa được; phòng VACANT', async () => { if (!ctx.ended) skip('chưa kết thúc'); const c = (await O.req('GET', `/contracts/${ctx.contract.id}`)).body; oneOf((await O.req('PATCH', `/contracts/${ctx.contract.id}`, { version: c.version, note: 'sau kết thúc' })).status, [409, 422]); eq((await O.req('GET', `/rooms/${ctx.room.id}`)).body.status, 'VACANT'); });
await tc('TC-96', 'UC-10', 'Danh sách giao dịch cọc của HĐ', async () => { if (!ctx.ended) skip('chưa kết thúc'); eq(need(await O.req('GET', `/contracts/${ctx.contract.id}/deposits`)).status, 200); });
await tc('TC-97', 'UC-10', 'Kết thúc lần 2 khác key -> 409/422', async () => { if (!ctx.ended) skip('chưa kết thúc'); const c = (await O.req('GET', `/contracts/${ctx.contract.id}`)).body; oneOf((await O.req('POST', `/contracts/${ctx.contract.id}/terminate`, { actual_end_date: today, damages: [], version: c.version }, idem())).status, [409, 422]); });

// ---------- Khác ----------
await tc('TC-100', 'UC-03', 'Dashboard chủ trọ', async () => { eq(need(await O.req('GET', '/dashboard')).status, 200); });
await tc('TC-101', 'BR phân quyền', 'Người thuê GET /reports/rooms -> 403', async () => { eq(need(await T.req('GET', '/reports/rooms')).status, 403); });
await tc('TC-102', 'UC-25', 'Yêu cầu của người thuê thiếu nội dung -> 400/422', async () => { oneOf(need(await T.req('POST', '/requests', { title: '' })).status, [400, 422]); });
await tc('TC-103', 'UC-25', 'Người thuê xem thông báo của mình', async () => { eq(need(await T.req('GET', '/my/notifications')).status, 200); });
await tc('TC-104', 'UC-02', 'Đăng xuất rồi /auth/me -> 401', async () => { const c = new Client(); await c.login('chutro'); oneOf((await c.req('POST', '/auth/logout', {})).status, [200, 201, 204]); eq((await c.req('GET', '/auth/me')).status, 401); });

// ---------- Xuất chứng từ, chi phí, yêu cầu, thông báo, báo cáo ----------
const raw = async (c, path) => { const r = await fetch(BASE + path, { headers: { cookie: Object.entries(c.cookies).map(([k, v]) => `${k}=${v}`).join('; ') } }); return { status: r.status, type: r.headers.get('content-type'), buf: Buffer.from(await r.arrayBuffer()) }; };
await tc('TC-110', 'UC-15', 'Xuất PDF hóa đơn AT-02; chủ trọ khác -> 404', async () => {
  const l = (await O.req('GET', '/invoices?size=100')).body.items.find((i) => i.total_amount === 3460000); if (!l) skip('không có hóa đơn mẫu');
  const r = await raw(O, `/invoices/${l.id}/pdf`); eq(r.status, 200); eq(r.buf.subarray(0, 5).toString(), '%PDF-'); eq((await raw(O2, `/invoices/${l.id}/pdf`)).status, 404); return `PDF ${r.buf.length} byte`; });
await tc('TC-111', 'UC-15', 'Xuất biên lai PDF', async () => { const p = (await O.req('GET', '/payments?size=100')).body.items.find((x) => x.kind === 'thu'); if (!p) skip('không có khoản thu'); const r = await raw(O, `/payments/${p.id}/receipt.pdf`); eq(r.status, 200); eq(r.buf.subarray(0, 5).toString(), '%PDF-'); });
await tc('TC-112', 'UC-16/BR-14', 'Ghi khoản chi; số tiền 0 -> 400', async () => {
  const b = { category: 'sua_chua', description: 'Thay ống nước ' + SFX, amount: 150000, spent_on: today }; eq((await O.req('POST', '/expenses', { ...b, amount: 0 })).status, 400);
  const r = await O.req('POST', '/expenses', b); eq(r.status, 201, short(r)); ctx.exp = r.body; });
await tc('TC-113', 'UC-16/BR-15', 'Hủy khoản chi: thiếu lý do -> 400; có lý do thì hủy, giữ lịch sử', async () => { if (!ctx.exp) skip('thiếu khoản chi'); const p = `/expenses/${ctx.exp.id}/cancel`; eq((await O.req('POST', p, { reason: '' })).status, 400); const r = await O.req('POST', p, { reason: 'Nhập nhầm khoản chi' }); oneOf(r.status, [200, 201], short(r)); });
await tc('TC-114', 'UC-25', 'Người thuê gửi yêu cầu', async () => { const r = await T.req('POST', '/requests', { kind: 'su_co', description: 'Bóng đèn hỏng ' + SFX }); eq(r.status, 201, short(r)); ctx.rq = r.body; });
await tc('TC-115', 'UC-17', 'Xử lý yêu cầu PENDING→IN_PROGRESS→DONE; mở lại thiếu lý do -> 422; chủ khác -> 404', async () => {
  if (!ctx.rq) skip('thiếu yêu cầu'); const p = `/requests/${ctx.rq.id}`; eq((await O2.req('GET', p)).status, 404);
  for (const status of ['IN_PROGRESS', 'DONE']) { const c = (await O.req('GET', p)).body; const r = await O.req('POST', p + '/status', { status, reason: 'Đã xử lý', version: c.version }); oneOf(r.status, [200, 201], short(r)); }
  const c = (await O.req('GET', p)).body; eq(c.status, 'DONE'); eq((await O.req('POST', p + '/status', { status: 'IN_PROGRESS', version: c.version })).status, 422); });
await tc('TC-116', 'UC-19/NFR-13', 'Chạy nhắc việc hai lần không sinh thông báo trùng', async () => { await O.req('POST', '/notifications/run-reminders', {}); const r = await O.req('POST', '/notifications/run-reminders', {}); oneOf(r.status, [200, 201], short(r)); eq(r.body.created, 0, short(r)); });
await tc('TC-117', 'UC-19/UC-27', 'Chủ trọ gửi thông báo; người thuê nhận và đánh dấu đã đọc', async () => {
  const title = 'Thông báo ' + SFX; const r = await O.req('POST', '/notifications', { title, body: 'Vệ sinh bể nước', audience_type: 'tat_ca' }); eq(r.status, 201, short(r));
  const n = (await T.req('GET', '/my/notifications?size=100')).body.items.find((x) => x.title === title); if (!n) throw new Error('người thuê không nhận được'); oneOf((await T.req('POST', `/my/notifications/${n.id}/read`, {})).status, [200, 201, 204]); });
await tc('TC-118', 'UC-20', 'Báo cáo thu chi và xuất CSV UTF-8 có BOM', async () => { const q = `from=${addDays(today, -90)}&to=${today}`; eq((await O.req('GET', '/reports/cashflow?' + q)).status, 200); const r = await raw(O, '/reports/export.csv?type=cashflow&' + q); eq(r.status, 200); eq(r.buf.subarray(0, 3).toString('hex'), 'efbbbf'); });
await tc('TC-119', 'UC-21', 'Người thuê xem phòng của mình', async () => { const r = await T.req('GET', '/my/rooms'); eq(r.status, 200, short(r)); });
await tc('TC-120', 'UC-06/NFR-05', 'Tải ảnh giả (nội dung không phải ảnh) bị từ chối', async () => {
  const room = (await O.req('GET', '/rooms?size=1')).body.items[0]; const f = new FormData(); f.append('file', new Blob(['khong phai anh'], { type: 'image/png' }), 'a.png');
  const r = await fetch(`${BASE}/rooms/${room.id}/photos`, { method: 'POST', body: f, headers: { cookie: Object.entries(O.cookies).map(([k, v]) => `${k}=${v}`).join('; '), 'x-csrf-token': O.csrf } }); oneOf(r.status, [400, 422]); });

await tc('TC-121', 'UC-07/NFR-05', 'Mời, kích hoạt (mã gõ chữ thường), xác nhận, thu hồi liên kết; không xem được tệp ảnh phòng khác', async () => {
  const t = await O.req('POST', '/tenants', { full_name: 'Người Thuê Mời', phone: '09' + String(Date.now()).slice(-8) }); eq(t.status, 201, short(t));
  const i = await O.req('POST', `/tenants/${t.body.id}/invite`, {}); oneOf(i.status, [200, 201], short(i));
  const u = 'moi' + SFX.toLowerCase(), a = await ANON.req('POST', '/auth/accept-invite', { invite_code: i.body.invite_code.toLowerCase(), login_name: u, password: 'Demo@1234' }); oneOf(a.status, [200, 201, 204], short(a));
  const l = await O.req('POST', `/tenants/${t.body.id}/confirm-link`, {}); oneOf(l.status, [200, 201], short(l));
  const N = new Client(); oneOf((await N.login(u)).status, [200, 201]); eq((await N.req('GET', '/my/rooms')).status, 200);
  const room = (await O.req('GET', '/rooms?size=1')).body.items[0], f = new FormData(); f.append('file', new Blob([Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')], { type: 'image/png' }), 'a.png');
  const up = await fetch(`${BASE}/rooms/${room.id}/photos`, { method: 'POST', body: f, headers: { cookie: Object.entries(O.cookies).map(([k, v]) => `${k}=${v}`).join('; '), 'x-csrf-token': O.csrf } }); const ph = await up.json(); oneOf(up.status, [200, 201], JSON.stringify(ph));
  eq((await raw(O, `/files/${ph.file_id}`)).status, 200, 'chủ xem ảnh'); eq((await raw(N, `/files/${ph.file_id}`)).status, 404, 'người thuê khác xem ảnh');
  const rv = await O.req('POST', `/tenants/${t.body.id}/revoke-link`, { reason: 'Thử thu hồi' }); oneOf(rv.status, [200, 201], short(rv)); oneOf((await N.req('GET', '/my/rooms')).status, [401, 403, 404], 'sau thu hồi'); });

// ---------- Sửa lỗi đợt 2 (mã tự sinh, PDF, quyền người thuê, kỳ cuối, cấu hình, hủy yêu cầu) ----------
const mkTenantClient = async (n) => { // người thuê mới có tài khoản đã liên kết
  const t = await O.req('POST', '/tenants', tenant('L' + n)); eq(t.status, 201, short(t)); const i = await O.req('POST', `/tenants/${t.body.id}/invite`, {});
  const u = 'nt' + n + SFX.toLowerCase(); oneOf((await ANON.req('POST', '/auth/accept-invite', { invite_code: i.body.invite_code, login_name: u, password: 'Demo@1234' })).status, [200, 201, 204]);
  oneOf((await O.req('POST', `/tenants/${t.body.id}/confirm-link`, {})).status, [200, 201]); const c = new Client(); oneOf((await c.login(u)).status, [200, 201]); return { c, t: t.body };
};
const newRoom = async (n) => { const r = await O.req('POST', '/rooms', roomBody(n + SFX)); eq(r.status, 201, short(r)); return r.body; };
const ym = (d) => d.slice(0, 7), firstOf = (y, m) => new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10); // m: 0..11, tự cuộn năm
const [Y, M] = [+today.slice(0, 4), +today.slice(5, 7) - 1];
const terminate = (id, v, actual) => O.req('POST', `/contracts/${id}/terminate`, { actual_end_date: actual, damages: [], refund_method: 'tien_mat', version: v }, idem());
await tc('TC-122', 'Mã tự sinh', 'Mã HĐ, hóa đơn, biên lai, yêu cầu theo mẫu dữ liệu mẫu', async () => {
  if (!ctx.contract || !ctx.inv || !ctx.pay || !ctx.rq) skip('thiếu dữ liệu');
  const m = (v, re, n) => { if (!re.test(v)) throw new Error(`${n}: ${v}`); };
  m(ctx.contract.code, /^HD-\d{4}-\d{3,}$/, 'HĐ'); m((await O.req('GET', `/invoices/${ctx.inv.id}`)).body.code, /^HD-\d{6,}$/, 'hóa đơn'); m(ctx.pay.receipt_code, /^PT-\d{6,}$/, 'biên lai'); m(ctx.rq.code, /^YC-\d{4,}$/, 'yêu cầu');
  return `${ctx.contract.code}, ${ctx.pay.receipt_code}, ${ctx.rq.code}`; });
await tc('TC-123', 'UC-14/UC-15', 'Khoản thu đã đảo có reversed_on/reversed_reason; biên lai PDF khoản thu và khoản đảo', async () => {
  if (!ctx.pay) skip('chưa thu'); const l = (await O.req('GET', `/payments?invoice_id=${ctx.inv.id}`)).body.items; const p = l.find((x) => x.id === ctx.pay.id), d = l.find((x) => x.kind === 'dao');
  if (!p?.reversed_on || p.reversed_reason !== 'Ghi nhầm' || p.effective) throw new Error('thiếu thông tin đảo: ' + JSON.stringify(p)); eq((await raw(O, `/payments/${p.id}/receipt.pdf`)).status, 200); eq((await raw(O, `/payments/${d.id}/receipt.pdf`)).status, 404); });
await tc('TC-124', 'UC-15', 'Hóa đơn đã hủy xuất PDF được (tiêu đề ĐÃ HỦY kiểm ở vitest pdf.spec.ts)', async () => {
  const i = (await O.req('GET', '/invoices?size=100')).body.items.find((x) => x.total_amount === 3526500 && ['ISSUED', 'OVERDUE'].includes(x.status)) ?? skip('không có hóa đơn mẫu phát hành chưa thu');
  const r = await O.req('POST', `/invoices/${i.id}/cancel`, { reason: 'Hủy để thử PDF' }); oneOf(r.status, [200, 201], short(r)); eq(r.body.status, 'CANCELLED');
  const p = await raw(O, `/invoices/${i.id}/pdf`); eq(p.status, 200); eq(p.buf.subarray(0, 5).toString(), '%PDF-'); });
await tc('TC-125', 'BR-03 kỳ cuối', 'Kỳ cuối: end_date là ngày ở cuối cùng (tính cả ngày đó)', async () => {
  if (!ctx.t2) skip('thiếu NT'); const A = await newRoom('K1'), B = await newRoom('K2');
  const s = firstOf(Y, M - 2), mid = firstOf(Y, M - 1).slice(0, 8) + '15', last = addDays(firstOf(Y, M), -1), p2 = firstOf(Y, M - 1);
  const mk = async (room, end) => { const r = await cpost(cbody({ room_id: room.id, start_date: s, end_date: end, members: [{ tenant_id: ctx.t2.id, is_representative: true }] })); eq(r.status, 201, short(r)); return r.body; };
  const a = await mk(A, mid), b = await mk(B, last);
  for (const k of [a, b]) await O.req('GET', `/contracts/${k.id}/periods`);
  const da = await O.req('POST', '/invoices', { contract_id: a.id, period_start: p2 }); eq(da.status, 201, short(da));
  eq(da.body.stay_days, 15, 'kết thúc 15 => 15 ngày'); eq(da.body.stay_to, addDays(mid, 1), 'stay_to loại trừ');
  const db = await O.req('POST', '/invoices', { contract_id: b.id, period_start: p2 }); eq(db.status, 201, short(db));
  const pd = Math.round((Date.parse(firstOf(Y, M)) - Date.parse(p2)) / 864e5); eq(db.body.stay_days, pd, 'kết thúc cuối tháng => cả kỳ');
  eq((await O.req('POST', '/invoices', { contract_id: a.id, period_start: firstOf(Y, M) })).status, 422, 'không có kỳ sau ngày kết thúc');
  for (const k of [a, b]) oneOf((await O.req('POST', `/contracts/${k.id}/cancel`, { reason: 'Dọn dữ liệu thử', version: k.version })).status, [200, 201]); return `15/${pd} ngày`; });
await tc('TC-126', 'UC-22/UC-25', 'Người thuê đã rời (left_on<=hôm nay): không xem HĐ cũ; left_on tương lai: xem được nhưng không gửi yêu cầu', async () => {
  const { c: N, t } = await mkTenantClient('A'); const s = addDays(today, -5);
  const mk = async (end) => { const rm = await newRoom('A' + end.slice(-2)); const r = await cpost(cbody({ room_id: rm.id, start_date: s, end_date: addDays(today, 30), members: [{ tenant_id: t.id, is_representative: true }] })); eq(r.status, 201, short(r)); return r.body; };
  const x = await mk('x1'), y = await mk('y2');
  eq((await N.req('GET', `/my/contracts/${x.id}`)).status, 200); oneOf((await terminate(x.id, x.version, today)).status, [200, 201]); eq((await N.req('GET', `/my/contracts/${x.id}`)).status, 404, 'đã rời hôm nay');
  oneOf((await terminate(y.id, y.version, addDays(today, 1))).status, [200, 201]); eq((await N.req('GET', `/my/contracts/${y.id}`)).status, 200, 'rời ngày mai vẫn đọc được lịch sử');
  if ((await N.req('GET', '/my/contracts')).body.some((k) => k.id === x.id)) throw new Error('danh sách còn HĐ đã rời');
  eq((await N.req('POST', '/requests', { kind: 'su_co', description: 'HĐ đã kết thúc ' + SFX })).status, 422, 'ghi cần HĐ đang hiệu lực'); });
await tc('TC-127', 'UC-26', 'Người thuê tự hủy yêu cầu: của mình ok; người khác 404; chủ 403; đã tiếp nhận / đã hủy 409', async () => {
  const mine = async () => { const r = await T.req('POST', '/requests', { kind: 'gop_y', description: 'Thử hủy ' + SFX }); eq(r.status, 201, short(r)); return r.body; };
  const other = await mkTenantClient('B'); const a = await mine();
  eq((await other.c.req('POST', `/requests/${a.id}/cancel`, { version: a.version, reason: 'Thử hủy' })).status, 404, 'người thuê khác');
  eq((await O.req('POST', `/requests/${a.id}/cancel`, { version: a.version, reason: 'Thử hủy' })).status, 403, 'chủ trọ');
  eq((await T.req('POST', `/requests/${a.id}/cancel`, { version: a.version })).status, 400, 'thiếu lý do'); eq((await T.req('POST', `/requests/${a.id}/cancel`, { version: 999, reason: 'Sai version' })).status, 409, 'sai version');
  const r = await T.req('POST', `/requests/${a.id}/cancel`, { version: a.version, reason: 'Không cần nữa' }); oneOf(r.status, [200, 201], short(r)); eq(r.body.status, 'CANCELLED');
  eq((await T.req('GET', `/requests/${a.id}`)).body.history.at(-1).to_status, 'CANCELLED'); eq((await T.req('POST', `/requests/${a.id}/cancel`, { version: r.body.version, reason: 'Hủy lần hai' })).status, 409, 'hủy lần 2');
  const b = await mine(); oneOf((await O.req('POST', `/requests/${b.id}/status`, { status: 'IN_PROGRESS', version: b.version })).status, [200, 201]);
  eq((await T.req('POST', `/requests/${b.id}/cancel`, { version: b.version + 1, reason: 'Thử hủy' })).status, 409, 'đã tiếp nhận'); });
await tc('TC-128', 'UC-02', 'Cấu hình: sai version -> 409 kể cả khi chỉ sửa hồ sơ; thiếu version -> 400; đúng version tăng version', async () => {
  const g = (await O.req('GET', '/settings')).body, p = { phone: g.chutro.phone ?? '0900000001' };
  eq((await O.req('PATCH', '/settings', { ...p, version: g.cauhinh.version + 5 })).status, 409, 'chỉ hồ sơ, sai version'); eq((await O.req('PATCH', '/settings', p)).status, 400, 'thiếu version');
  const r = await O.req('PATCH', '/settings', { ...p, version: g.cauhinh.version }); eq(r.status, 200, short(r)); eq(r.body.cauhinh.version, g.cauhinh.version + 1); });
await tc('TC-129', 'UC-08', 'Hợp đồng không gửi payment_due_days lấy default_payment_due_days của chủ trọ', async () => {
  const g = (await O.req('GET', '/settings')).body; const up = await O.req('PATCH', '/settings', { default_payment_due_days: 9, version: g.cauhinh.version }); eq(up.status, 200, short(up));
  try { const rm = await newRoom('D'); const { payment_due_days, ...b } = cbody({ room_id: rm.id, start_date: addDays(today, 3000), end_date: addDays(today, 3100) }); const r = await cpost(b); eq(r.status, 201, short(r));
    eq((await O.req('GET', `/contracts/${r.body.id}`)).body.payment_due_days, 9); await O.req('POST', `/contracts/${r.body.id}/cancel`, { reason: 'Dọn dữ liệu thử', version: r.body.version }); }
  finally { await O.req('PATCH', '/settings', { default_payment_due_days: g.cauhinh.default_payment_due_days, version: up.body.cauhinh.version }); } });

// ---------- Ghi kết quả ----------
const count = (s) => results.filter((r) => r.status === s).length;
const out = { generated_at: new Date().toISOString(), base_url: BASE, schema: 'DỰNG LẠI từ từ điển dữ liệu (không phải schema gốc)', suffix: SFX, summary: { total: results.length, passed: count('Đạt'), failed: count('Không đạt'), not_run: count('Chưa thực hiện') }, results };
safeWrite(OUT, JSON.stringify(out, null, 2), 'utf8');
console.log(out.summary);
