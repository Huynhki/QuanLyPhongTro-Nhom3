import { Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { IsIn, IsInt, IsNotEmpty, IsNumber, IsOptional, IsString, Matches, MaxLength, Min } from 'class-validator';
import { Me, Principal, Roles } from '../../platform/auth';
import { ServicesService } from './services.service';

const D = /^\d{4}-\d{2}-\d{2}$/;
export class CreateServiceDto {
  @IsString({ message: 'Tên dịch vụ không hợp lệ' }) @IsNotEmpty({ message: 'Tên dịch vụ là bắt buộc' }) @MaxLength(100, { message: 'Tên tối đa 100 ký tự' }) name!: string;
  @IsIn(['dien', 'nuoc', 'khac'], { message: 'Loại dịch vụ phải là dien, nuoc hoặc khac' }) service_type!: string;
  @IsIn(['theo_chi_so', 'theo_phong', 'theo_nguoi'], { message: 'Cách tính không hợp lệ' }) billing_method!: string;
  @IsString({ message: 'Đơn vị không hợp lệ' }) @IsNotEmpty({ message: 'Đơn vị là bắt buộc' }) unit!: string;
}
export class PatchServiceDto {
  @IsInt({ message: 'Phiên bản không hợp lệ' }) version!: number;
  @IsOptional() @IsString() @MaxLength(100) name?: string;
  @IsOptional() @IsString() unit?: string;
  @IsOptional() archived?: boolean;
}
export class CreatePriceDto {
  @IsInt({ message: 'Dãy không hợp lệ' }) branch_id!: number;
  @IsNumber({}, { message: 'Đơn giá không hợp lệ' }) @Min(0, { message: 'Đơn giá không được âm' }) unit_price!: number;
  @Matches(D, { message: 'Ngày hiệu lực phải dạng yyyy-MM-dd' }) effective_from!: string;
  @IsOptional() @IsString() note?: string;
}

@ApiTags('services')
@Controller()
export class ServicesController {
  constructor(private s: ServicesService) {}
  @Roles('OWNER') @Get('services') list(@Me() me: Principal, @Query() q: any) { return this.s.list(me, q); }
  @Roles('OWNER') @Post('services') create(@Me() me: Principal, @Body() b: CreateServiceDto) { return this.s.create(me, b); }
  @Roles('OWNER') @Patch('services/:id') patch(@Me() me: Principal, @Param('id', ParseIntPipe) id: number, @Body() b: PatchServiceDto) { return this.s.patch(me, id, b); }
  @Roles('OWNER') @Get('services/:id/prices') prices(@Me() me: Principal, @Param('id', ParseIntPipe) id: number) { return this.s.prices(me, id); }
  @Roles('OWNER') @Post('services/:id/prices') addPrice(@Me() me: Principal, @Param('id', ParseIntPipe) id: number, @Body() b: CreatePriceDto) { return this.s.addPrice(me, id, b); }
}
