import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsArray, IsBoolean, IsInt, IsNotEmpty, IsNumber, IsOptional, IsString, Matches, Max, Min, MinLength, ValidateNested, ArrayMinSize } from 'class-validator';
import { Me, Principal, Roles } from '../../platform/auth';
import { ContractsService } from './contracts.service';

const D = /^\d{4}-\d{2}-\d{2}$/;
const dmsg = { message: 'Ngày phải dạng yyyy-MM-dd' };
export class MemberDto {
  @IsInt({ message: 'Người thuê không hợp lệ' }) tenant_id!: number;
  @IsBoolean({ message: 'is_representative phải là true/false' }) is_representative!: boolean;
  @IsOptional() @Matches(D, dmsg) joined_on?: string;
  @IsOptional() @IsString() relation?: string;
}
export class SvcDto {
  @IsInt({ message: 'Dịch vụ không hợp lệ' }) service_id!: number;
  @IsNumber({}, { message: 'Đơn giá không hợp lệ' }) @Min(0, { message: 'Đơn giá không được âm' }) unit_price!: number;
  @IsOptional() @IsNumber() quantity?: number;
}
export class CreateContractDto {
  @IsOptional() @IsString() @MinLength(3, { message: 'Mã hợp đồng 3–30 ký tự' }) code?: string;
  @IsInt({ message: 'Phòng không hợp lệ' }) room_id!: number;
  @Matches(D, dmsg) start_date!: string;
  @Matches(D, dmsg) end_date!: string;
  @IsInt() @Min(1, { message: 'Ngày gốc kỳ từ 1 đến 31' }) @Max(31, { message: 'Ngày gốc kỳ từ 1 đến 31' }) period_anchor_day!: number;
  @IsInt({ message: 'Giá thuê không hợp lệ' }) @Min(0) monthly_rent!: number;
  @IsInt({ message: 'Tiền cọc không hợp lệ' }) @Min(0) deposit_agreed!: number;
  @IsOptional() @IsInt() @Min(0, { message: 'Hạn đóng 0–60 ngày' }) @Max(60, { message: 'Hạn đóng 0–60 ngày' }) payment_due_days?: number; // bỏ trống: lấy default_payment_due_days của chủ trọ
  @IsArray() @ArrayMinSize(1, { message: 'Cần ít nhất một thành viên' }) @ValidateNested({ each: true }) @Type(() => MemberDto) members!: MemberDto[];
  @IsOptional() @IsArray() @ValidateNested({ each: true }) @Type(() => SvcDto) services?: SvcDto[];
  @IsOptional() @IsString() note?: string;
}
export class PatchContractDto {
  @IsInt({ message: 'Phiên bản không hợp lệ' }) version!: number;
  @IsOptional() @IsString() note?: string;
}
export class RenewDto {
  @Matches(D, dmsg) new_end_date!: string;
  @IsOptional() @IsInt() @Min(0) monthly_rent?: number;
  @IsString() @IsNotEmpty({ message: 'Lý do là bắt buộc' }) @MinLength(3, { message: 'Lý do tối thiểu 3 ký tự' }) reason!: string;
  @IsInt({ message: 'Phiên bản không hợp lệ' }) version!: number;
}
export class CancelDto {
  @IsString() @MinLength(3, { message: 'Lý do tối thiểu 3 ký tự' }) reason!: string;
  @IsInt({ message: 'Phiên bản không hợp lệ' }) version!: number;
}
export class LeaveDto { @Matches(D, dmsg) left_on!: string; }

@ApiTags('contracts')
@Controller()
export class ContractsController {
  constructor(private s: ContractsService) {}
  @Roles('OWNER') @Get('contracts') list(@Me() me: Principal, @Query() q: any) { return this.s.list(me, q); }
  @Roles('OWNER') @Post('contracts') create(@Me() me: Principal, @Body() b: CreateContractDto) { return this.s.create(me, b); }
  @Roles('OWNER') @Get('contracts/:id') get(@Me() me: Principal, @Param('id', ParseIntPipe) id: number) { return this.s.detail(me, id, false); }
  @Roles('OWNER') @Patch('contracts/:id') patch(@Me() me: Principal, @Param('id', ParseIntPipe) id: number, @Body() b: PatchContractDto) { return this.s.patch(me, id, b); }
  @Roles('OWNER') @Post('contracts/:id/renew') renew(@Me() me: Principal, @Param('id', ParseIntPipe) id: number, @Body() b: RenewDto) { return this.s.renew(me, id, b); }
  @Roles('OWNER') @Post('contracts/:id/cancel') cancel(@Me() me: Principal, @Param('id', ParseIntPipe) id: number, @Body() b: CancelDto) { return this.s.cancel(me, id, b); }
  @Roles('OWNER') @Post('contracts/:id/members') addMember(@Me() me: Principal, @Param('id', ParseIntPipe) id: number, @Body() b: MemberDto) { return this.s.addMember(me, id, b); }
  @Roles('OWNER') @Post('contracts/:id/members/:mid/leave') leave(@Me() me: Principal, @Param('id', ParseIntPipe) id: number, @Param('mid', ParseIntPipe) mid: number, @Body() b: LeaveDto) { return this.s.leave(me, id, mid, b); }
  @Roles('TENANT') @Get('my/contracts') mine(@Me() me: Principal) { return this.s.mine(me); }
  @Roles('TENANT') @Get('my/contracts/:id') myOne(@Me() me: Principal, @Param('id', ParseIntPipe) id: number) { return this.s.detail(me, id, true); }
}
