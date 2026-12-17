import { Injectable } from '@nestjs/common';
import { IsInt, IsNumber, IsOptional, IsString, Matches, Min } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { Db } from '../../platform/db';
import { Audit } from '../../platform/audit';
import { Clock } from '../../platform/clock';
import { ContractAccess } from '../../platform/access';
import { Principal } from '../../platform/auth';
import { NotFound, Conflict, Unprocessable } from '../../platform/errors';
import { parsePage } from '../../platform/paging';
import { ensurePeriods } from './periods';

export class CreateReadingDto {
  @ApiProperty() @IsInt() contract_id!: number;
  @ApiProperty() @IsInt() service_id!: number;
  @ApiProperty({ example: '2026-12-01' }) @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Ngày đầu kỳ phải có dạng yyyy-MM-dd' }) period_start!: string;
  @ApiProperty() @IsNumber({}, { message: 'Chỉ số đầu phải là số' }) @Min(0, { message: 'Chỉ số đầu không được âm' }) start_reading!: number;
  @ApiProperty() @IsNumber({}, { message: 'Chỉ số cuối phải là số' }) @Min(0, { message: 'Chỉ số cuối không được âm' }) end_reading!: number;
  @ApiProperty({ required: false }) @IsOptional() @IsString() note?: string;
}
export class PatchReadingDto {
  @ApiProperty() @IsInt() version!: number;
  @ApiProperty({ required: false }) @IsOptional() @IsNumber() @Min(0) start_reading?: number;
  @ApiProperty({ required: false }) @IsOptional() @IsNumber() @Min(0) end_reading?: number;
  @ApiProperty({ required: false }) @IsOptional() @IsString() note?: string;
}
export class VersionDto { @ApiProperty() @IsInt() version!: number; }

const COLS = `r.id, r.contract_id, r.period_id, r.room_id, r.service_id, r.segment_no, r.reading_start AS start_reading,
  r.reading_end AS end_reading, r.usage_qty, r.read_on::text AS read_on, r.status, r.meter_change_note AS note, r.version,
  p.period_start::text AS period_start, s.name AS service_name, s.unit AS service_unit, ph.code AS room_code, hd.code AS contract_code`;
const FROM = `chiso_diennuoc r JOIN kythue p ON p.id=r.period_id JOIN dichvu s ON s.id=r.service_id JOIN phong ph ON ph.id=r.room_id JOIN hopdong hd ON hd.id=r.contract_id`;
const out = (r: any) => r && { ...r, status: r.status === 'da_chot' ? 'FINALIZED' : 'DRAFT',
  start_reading: +r.start_reading, end_reading: r.end_reading == null ? null : +r.end_reading, usage_qty: r.usage_qty == null ? null : +r.usage_qty };

@Injectable()
export class MetersService {
  constructor(private db: Db, private audit: Audit, private clock: Clock, private access: ContractAccess) {}

  periods(me: Principal, contractId: number) {
    return this.db.tx(async c => {
      if (!(await ensurePeriods(c, me.ownerId, contractId))) throw new NotFound();
      return c.query(`SELECT id, contract_id, room_id, anchor_day, period_start::text, period_end::text, period_days
        FROM kythue WHERE contract_id=$1 AND owner_id=$2 ORDER BY period_start`, [contractId, me.ownerId]);
    });
  }

  async list(me: Principal, q: any) {
    const w = ['r.owner_id=$1']; const p: any[] = [me.ownerId];
    if (q.contract_id) { p.push(+q.contract_id); w.push(`r.contract_id=$${p.length}`); }
    if (q.room_id) { p.push(+q.room_id); w.push(`r.room_id=$${p.length}`); }
    const { page, size, offset } = parsePage(q), where = w.join(' AND ');
    const total = (await this.db.query(`SELECT count(*)::int n FROM chiso_diennuoc r WHERE ${where}`, p))[0].n;
    const rows = await this.db.query(`SELECT ${COLS} FROM ${FROM} WHERE ${where} ORDER BY p.period_start DESC, ph.code, r.service_id, r.segment_no, r.id LIMIT ${size} OFFSET ${offset}`, p);
    return { items: rows.map(out), total, page, size };
  }

  async mine(me: Principal) {
    const ids = await this.access.contractIds(me);
    if (!ids.length) return [];
    const rows = await this.db.query(`SELECT ${COLS} FROM ${FROM} WHERE r.owner_id=$1 AND r.contract_id=ANY($2) AND r.status='da_chot'
      ORDER BY p.period_start DESC, r.service_id, r.segment_no`, [me.ownerId, ids]);
    return rows.map(out);
  }

  create(me: Principal, d: CreateReadingDto) {
    if (d.end_reading < d.start_reading) throw new Unprocessable('READING_INVALID', 'Chỉ số cuối không được nhỏ hơn chỉ số đầu', 'end_reading');
    return this.db.tx(async c => {
      if (!(await ensurePeriods(c, me.ownerId, d.contract_id))) throw new NotFound();
      const per = await c.one<any>(`SELECT id, room_id FROM kythue WHERE contract_id=$1 AND owner_id=$2 AND period_start=$3`, [d.contract_id, me.ownerId, d.period_start]);
      if (!per) throw new Unprocessable('PERIOD_NOT_FOUND', 'Không có kỳ thuê bắt đầu vào ngày này', 'period_start');
      const sv = await c.one<any>(`SELECT 1 FROM dichvu WHERE id=$1 AND owner_id=$2 AND billing_method='theo_chi_so'`, [d.service_id, me.ownerId]);
      if (!sv) throw new Unprocessable('SERVICE_NOT_METERED', 'Dịch vụ không tính theo chỉ số', 'service_id');
      const seg = (await c.one<any>(`SELECT COALESCE(MAX(segment_no),0)+1 AS n FROM chiso_diennuoc WHERE room_id=$1 AND service_id=$2 AND period_id=$3`, [per.room_id, d.service_id, per.id])).n;
      if (seg > 1 && !d.note) throw new Unprocessable('METER_NOTE_REQUIRED', 'Đoạn đo thứ hai trở đi phải có ghi chú thay đồng hồ', 'note');
      const r = await c.one<any>(`INSERT INTO chiso_diennuoc(owner_id,contract_id,period_id,room_id,service_id,segment_no,reading_start,reading_end,meter_change_note,recorded_by)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`, [me.ownerId, d.contract_id, per.id, per.room_id, d.service_id, seg, d.start_reading, d.end_reading, d.note ?? null, me.accountId]);
      await this.audit.log(c, me, { action: 'meter.create', entity: 'chiso_diennuoc', entityId: r.id, after: d });
      return out(await c.one(`SELECT ${COLS} FROM ${FROM} WHERE r.id=$1`, [r.id]));
    });
  }

  patch(me: Principal, id: number, d: PatchReadingDto) {
    return this.db.tx(async c => {
      const b = await c.one<any>(`SELECT * FROM chiso_diennuoc WHERE id=$1 AND owner_id=$2 FOR UPDATE`, [id, me.ownerId]);
      if (!b) throw new NotFound();
      if (b.version !== d.version) throw new Conflict('VERSION_CONFLICT', 'Dữ liệu đã được thay đổi, hãy tải lại');
      if (b.status !== 'nhap') throw new Conflict('READING_FINALIZED', 'Chỉ số đã chốt, không thể sửa');
      const s = d.start_reading ?? +b.reading_start, e = d.end_reading ?? (b.reading_end == null ? null : +b.reading_end);
      if (e != null && e < s) throw new Unprocessable('READING_INVALID', 'Chỉ số cuối không được nhỏ hơn chỉ số đầu', 'end_reading');
      await c.query(`UPDATE chiso_diennuoc SET reading_start=$2, reading_end=$3, meter_change_note=$4, version=version+1, updated_at=now() WHERE id=$1`,
        [id, s, e, d.note ?? b.meter_change_note]);
      await this.audit.log(c, me, { action: 'meter.update', entity: 'chiso_diennuoc', entityId: id, before: b, after: d });
      return out(await c.one(`SELECT ${COLS} FROM ${FROM} WHERE r.id=$1`, [id]));
    });
  }

  finalize(me: Principal, id: number, d: VersionDto) {
    return this.db.tx(async c => {
      const b = await c.one<any>(`SELECT * FROM chiso_diennuoc WHERE id=$1 AND owner_id=$2 FOR UPDATE`, [id, me.ownerId]);
      if (!b) throw new NotFound();
      if (b.status === 'da_chot') return out(await c.one(`SELECT ${COLS} FROM ${FROM} WHERE r.id=$1`, [id]));
      if (b.version !== d.version) throw new Conflict('VERSION_CONFLICT', 'Dữ liệu đã được thay đổi, hãy tải lại');
      if (b.reading_end == null) throw new Unprocessable('READING_INCOMPLETE', 'Chưa có chỉ số cuối để chốt', 'end_reading');
      await c.query(`UPDATE chiso_diennuoc SET status='da_chot', read_on=$2, finalized_at=now(), finalized_by=$3, version=version+1, updated_at=now() WHERE id=$1`,
        [id, this.clock.today(), me.accountId]);
      await this.audit.log(c, me, { action: 'meter.finalize', entity: 'chiso_diennuoc', entityId: id });
      return out(await c.one(`SELECT ${COLS} FROM ${FROM} WHERE r.id=$1`, [id]));
    });
  }
}
