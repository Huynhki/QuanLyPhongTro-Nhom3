import { Body, Controller, Get, Injectable, Module, Patch } from '@nestjs/common';
import { ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsEmail, IsInt, IsOptional, IsString, Length, Max, MaxLength, Min } from 'class-validator';
import { Db } from '../../platform/db';
import { Audit } from '../../platform/audit';
import { Me, Principal, Roles } from '../../platform/auth';
import { Conflict } from '../../platform/errors';

class SettingsDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(1, 100) full_name?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(6, 20) phone?: string;
  @ApiPropertyOptional() @IsOptional() @IsEmail() contact_email?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) payment_note?: string;
  @ApiPropertyOptional({ type: [Number] }) @IsOptional() @IsArray() @ArrayMinSize(1) @ArrayMaxSize(5) @IsInt({ each: true }) @Min(0, { each: true }) @Max(30, { each: true }) contract_reminder_days?: number[];
  @ApiPropertyOptional({ type: [Number] }) @IsOptional() @IsArray() @ArrayMinSize(1) @ArrayMaxSize(5) @IsInt({ each: true }) @Min(0, { each: true }) @Max(30, { each: true }) invoice_reminder_days?: number[];
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) @Max(60) default_payment_due_days?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() email_enabled?: boolean;
  @ApiProperty({ description: 'version của cauhinh_chutro; lệch -> 409 (kiểm cả khi chỉ sửa hồ sơ)' }) @IsInt({ message: 'Thiếu phiên bản (version).' }) version!: number;
}
class ProfileDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(1, 100) full_name?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(6, 20) phone?: string;
  @ApiPropertyOptional() @IsOptional() @IsEmail() contact_email?: string;
}
const CT = ['full_name', 'phone', 'contact_email', 'payment_note'], CH = ['contract_reminder_days', 'invoice_reminder_days', 'default_payment_due_days', 'email_enabled'];

@Injectable()
export class SettingsService {
  constructor(private db: Db, private audit: Audit) {}
  async get(me: Principal) {
    const [chutro] = await this.db.query(`SELECT id,full_name,phone,contact_email,payment_note,version FROM chutro WHERE id=$1`, [me.ownerId]);
    const [cauhinh] = await this.db.query(`SELECT contract_reminder_days,invoice_reminder_days,default_payment_due_days,email_enabled,timezone,version FROM cauhinh_chutro WHERE owner_id=$1`, [me.ownerId]);
    return { chutro, cauhinh };
  }
  private async upd(c: any, table: string, key: string, id: number, fields: string[], b: any, version?: number) {
    const sets = fields.filter(f => b[f] !== undefined);
    if (!sets.length && version === undefined) return;
    const row = await c.one(`UPDATE ${table} SET ${[...sets.map((f, i) => `${f}=$${i + 3}`), 'version=version+1', 'updated_at=now()'].join(',')} WHERE ${key}=$1 AND version=COALESCE($2,version) RETURNING version`, [id, version ?? null, ...sets.map(f => b[f])]);
    if (!row) throw new Conflict('VERSION_CONFLICT', 'Dữ liệu đã được người khác thay đổi, hãy tải lại');
  }
  async patch(me: Principal, b: SettingsDto) {
    const before = await this.get(me);
    await this.db.tx(async c => {
      await this.upd(c, 'chutro', 'id', me.ownerId, CT, b);
      await this.upd(c, 'cauhinh_chutro', 'owner_id', me.ownerId, CH, b, b.version);
      await this.audit.log(c, me, { action: 'cauhinh.sua', entity: 'cauhinh_chutro', entityId: me.ownerId, before, after: b });
    });
    return this.get(me);
  }
  async profile(me: Principal, b: ProfileDto) {
    await this.db.tx(async c => {
      if (me.role === 'OWNER') await this.upd(c, 'chutro', 'id', me.ownerId, ['full_name', 'phone', 'contact_email'], b);
      else if (me.tenantId) await this.upd(c, 'nguoithue', 'id', me.tenantId, ['phone'], b); // người thuê chỉ tự sửa số điện thoại
    });
    return { ok: true };
  }
}
@ApiTags('settings')
@Controller()
export class SettingsController {
  constructor(private s: SettingsService) {}
  @Roles('OWNER') @Get('settings') get(@Me() me: Principal) { return this.s.get(me); }
  @Roles('OWNER') @Patch('settings') patch(@Me() me: Principal, @Body() b: SettingsDto) { return this.s.patch(me, b); }
  @Roles('OWNER', 'TENANT') @Patch('me/profile') profile(@Me() me: Principal, @Body() b: ProfileDto) { return this.s.profile(me, b); }
}
@Module({ controllers: [SettingsController], providers: [SettingsService] })
export class SettingsModule {}
