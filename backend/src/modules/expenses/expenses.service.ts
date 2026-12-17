import { Injectable } from '@nestjs/common';
import { IsIn, IsInt, IsOptional, IsString, Length, Matches, Min } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { Db } from '../../platform/db';
import { Audit } from '../../platform/audit';
import { Principal } from '../../platform/auth';
import { parsePage } from '../../platform/paging';
import { NotFound, Conflict, Unprocessable } from '../../platform/errors';

const CATS = ['sua_chua', 'bao_tri', 'dien_nuoc_chung', 'khac'];
export class ExpenseDto {
  @ApiProperty({ required: false }) @IsOptional() @IsInt() branch_id?: number;
  @ApiProperty({ required: false }) @IsOptional() @IsInt() room_id?: number;
  @ApiProperty({ enum: CATS }) @IsIn(CATS, { message: 'Nhóm chi phí không hợp lệ' }) category!: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() label?: string;
  @ApiProperty() @IsString() @Length(1, 1000, { message: 'Nội dung chi từ 1 đến 1000 ký tự' }) description!: string;
  @ApiProperty() @IsInt({ message: 'Số tiền phải là số nguyên' }) @Min(1, { message: 'Số tiền phải lớn hơn 0' }) amount!: number;
  @ApiProperty() @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Ngày chi phải có dạng yyyy-MM-dd' }) spent_on!: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() performer?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() reference_no?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsInt() file_id?: number;
}
export class PatchExpenseDto {
  @ApiProperty() @IsInt() version!: number;
  @ApiProperty({ required: false }) @IsOptional() @IsIn(CATS) category?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() label?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() @Length(1, 1000) description?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsInt() @Min(1) amount?: number;
  @ApiProperty({ required: false }) @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) spent_on?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() performer?: string;
  @ApiProperty({ required: false }) @IsOptional() @IsString() reference_no?: string;
}
export class CancelExpenseDto { @ApiProperty() @IsString() @Length(5, 500, { message: 'Lý do phải từ 5 ký tự' }) reason!: string; }

const SEL = `SELECT e.id, e.branch_id, e.room_id, e.category, e.label, e.description, e.amount::float8 AS amount, e.spent_on::text, e.performer,
  e.reference_no, e.file_id, e.cancelled_at, e.cancel_reason, e.version, (e.cancelled_at IS NOT NULL) AS cancelled, b.name AS branch_name FROM chiphi e LEFT JOIN daytro b ON b.id=e.branch_id`;
const PATCHABLE = ['category', 'label', 'description', 'amount', 'spent_on', 'performer', 'reference_no'];

@Injectable()
export class ExpensesService {
  constructor(private db: Db, private audit: Audit) {}

  async list(me: Principal, q: any) {
    const { page, size, offset } = parsePage(q);
    const w = ['e.owner_id=$1']; const a: any[] = [me.ownerId];
    for (const k of ['branch_id', 'room_id']) if (q[k]) { a.push(+q[k]); w.push(`e.${k}=$${a.length}`); }
    if (q.category) { a.push(q.category); w.push(`e.category=$${a.length}`); }
    if (q.from) { a.push(q.from); w.push(`e.spent_on>=$${a.length}`); }
    if (q.to) { a.push(q.to); w.push(`e.spent_on<=$${a.length}`); }
    if (q.q) { a.push(`%${q.q}%`); w.push(`(e.description ILIKE $${a.length} OR e.reference_no ILIKE $${a.length})`); }
    const where = w.join(' AND ');
    const total = +(await this.db.query<any>(`SELECT COUNT(*) AS n FROM chiphi e WHERE ${where}`, a))[0].n;
    return { items: await this.db.query(`${SEL} WHERE ${where} ORDER BY e.spent_on DESC, e.id DESC LIMIT ${size} OFFSET ${offset}`, a), total, page, size };
  }

  create(me: Principal, d: ExpenseDto) {
    if (d.room_id && !d.branch_id) throw new Unprocessable('BRANCH_REQUIRED', 'Chi phí theo phòng phải chọn dãy', 'branch_id');
    return this.db.tx(async c => {
      const r = await c.one<any>(`INSERT INTO chiphi(owner_id,branch_id,room_id,category,label,description,amount,spent_on,performer,reference_no,file_id,recorded_by)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id`,
        [me.ownerId, d.branch_id ?? null, d.room_id ?? null, d.category, d.label ?? null, d.description, d.amount, d.spent_on, d.performer ?? null, d.reference_no ?? null, d.file_id ?? null, me.accountId]);
      await this.audit.log(c, me, { action: 'expense.create', entity: 'chiphi', entityId: r.id, after: d });
      return c.one(`${SEL} WHERE e.id=$1`, [r.id]);
    });
  }

  patch(me: Principal, id: number, d: PatchExpenseDto) {
    return this.db.tx(async c => {
      const b = await c.one<any>(`SELECT * FROM chiphi WHERE id=$1 AND owner_id=$2 FOR UPDATE`, [id, me.ownerId]);
      if (!b) throw new NotFound();
      if (b.version !== d.version) throw new Conflict('VERSION_CONFLICT', 'Dữ liệu đã được thay đổi, hãy tải lại');
      if (b.cancelled_at) throw new Conflict('EXPENSE_CANCELLED', 'Khoản chi đã hủy, không thể sửa');
      const keys = PATCHABLE.filter(k => (d as any)[k] !== undefined);
      if (keys.length) await c.query(`UPDATE chiphi SET ${keys.map((k, i) => `${k}=$${i + 2}`).join(',')}, version=version+1, updated_at=now() WHERE id=$1`, [id, ...keys.map(k => (d as any)[k])]);
      await this.audit.log(c, me, { action: 'expense.update', entity: 'chiphi', entityId: id, before: b, after: d });
      return c.one(`${SEL} WHERE e.id=$1`, [id]);
    });
  }

  cancel(me: Principal, id: number, d: CancelExpenseDto) {
    return this.db.tx(async c => {
      const b = await c.one<any>(`SELECT * FROM chiphi WHERE id=$1 AND owner_id=$2 FOR UPDATE`, [id, me.ownerId]);
      if (!b) throw new NotFound();
      if (!b.cancelled_at) {
        await c.query(`UPDATE chiphi SET cancelled_at=now(), cancelled_by=$2, cancel_reason=$3, version=version+1, updated_at=now() WHERE id=$1`, [id, me.accountId, d.reason]);
        await this.audit.log(c, me, { action: 'expense.cancel', entity: 'chiphi', entityId: id, before: b, reason: d.reason });
      }
      return c.one(`${SEL} WHERE e.id=$1`, [id]);
    });
  }
}
