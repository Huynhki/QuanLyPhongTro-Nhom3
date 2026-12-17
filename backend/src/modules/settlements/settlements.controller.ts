import { Body, Controller, Get, Param, ParseIntPipe, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsArray, IsIn, IsInt, IsOptional, IsString, Matches, Min, MinLength, ValidateNested } from 'class-validator';
import { Me, Principal, Roles } from '../../platform/auth';
import { IdemKey } from '../../platform/idempotency';
import { SettlementsService } from './settlements.service';

const D = /^\d{4}-\d{2}-\d{2}$/;
const dmsg = { message: 'Ngày phải dạng yyyy-MM-dd' };
export class DamageDto {
  @IsInt({ message: 'Số tiền không hợp lệ' }) @Min(1, { message: 'Số tiền phải lớn hơn 0' }) amount!: number;
  @IsString() @MinLength(3, { message: 'Lý do khấu trừ tối thiểu 3 ký tự' }) reason!: string;
}
export class TerminateDto {
  @Matches(D, dmsg) actual_end_date!: string;
  @IsArray() @ValidateNested({ each: true }) @Type(() => DamageDto) damages!: DamageDto[];
  @IsOptional() @IsString() refund_method?: string;
  @IsInt({ message: 'Phiên bản không hợp lệ' }) version!: number;
}
export class DepositDto {
  @IsIn(['nhan_coc', 'dao'], { message: 'Loại giao dịch phải là nhan_coc hoặc dao' }) txn_type!: string;
  @IsOptional() @IsInt() @Min(1, { message: 'Số tiền phải lớn hơn 0' }) amount?: number;
  @Matches(D, dmsg) txn_date!: string;
  @IsOptional() @IsInt() reversed_txn_id?: number;
  @IsOptional() @IsInt() hold_id?: number;
  @IsOptional() @IsString() reason?: string;
  @IsOptional() @IsString() note?: string;
}

@ApiTags('settlements')
@Controller('contracts')
export class SettlementsController {
  constructor(private s: SettlementsService) {}
  @Roles('OWNER') @Get(':id/settlement-preview') preview(@Me() me: Principal, @Param('id', ParseIntPipe) id: number, @Query('actual_end_date') d: string, @Query('damages_total') k?: string) { return this.s.preview(me, id, d, Number(k ?? 0)); }
  @Roles('OWNER') @Post(':id/terminate') terminate(@Me() me: Principal, @Param('id', ParseIntPipe) id: number, @Body() b: TerminateDto, @IdemKey() key: string) { return this.s.terminate(me, id, b, key); }
  @Roles('OWNER') @Post(':id/deposits') deposit(@Me() me: Principal, @Param('id', ParseIntPipe) id: number, @Body() b: DepositDto, @IdemKey() key: string) { return this.s.deposit(me, id, b, key); }
  @Roles('OWNER') @Get(':id/deposits') deposits(@Me() me: Principal, @Param('id', ParseIntPipe) id: number) { return this.s.deposits(me, id); }
}
