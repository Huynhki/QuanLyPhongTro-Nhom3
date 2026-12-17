import { Body, Controller, Get, Param, ParseIntPipe, Post, Query } from '@nestjs/common';
import { ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsIn, IsInt, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { Me, Roles, Principal } from '../../platform/auth';
import { RequestsService } from './requests.service';

class CreateRequestDto {
  @ApiProperty({ enum: ['su_co', 'gop_y'] }) @IsIn(['su_co', 'gop_y'], { message: 'Loại yêu cầu phải là su_co hoặc gop_y.' }) kind!: string;
  @ApiProperty() @IsString() @MinLength(1, { message: 'Nội dung không được để trống.' }) @MaxLength(2000, { message: 'Nội dung tối đa 2000 ký tự.' }) description!: string;
  @ApiPropertyOptional() @IsOptional() @IsInt({ message: 'Hợp đồng không hợp lệ.' }) contract_id?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt({ message: 'Tệp không hợp lệ.' }) file_id?: number;
}
class StatusDto {
  @ApiProperty({ enum: ['PENDING', 'IN_PROGRESS', 'DONE'] }) @IsIn(['PENDING', 'IN_PROGRESS', 'DONE'], { message: 'Trạng thái không hợp lệ.' }) status!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000, { message: 'Lý do tối đa 2000 ký tự.' }) reason?: string;
  @ApiProperty() @IsInt({ message: 'Thiếu phiên bản (version).' }) version!: number;
}
class CancelDto {
  @ApiProperty() @IsInt({ message: 'Thiếu phiên bản (version).' }) version!: number;
  @ApiProperty() @IsString() @MinLength(3, { message: 'Lý do phải từ 3 ký tự.' }) @MaxLength(500) reason!: string; // nhật ký .huy bắt buộc lý do (ck_nhatky_ly_do)
}
class ReplyDto {
  @ApiProperty() @IsString() @MinLength(1, { message: 'Nội dung phản hồi không được để trống.' }) @MaxLength(2000, { message: 'Phản hồi tối đa 2000 ký tự.' }) body!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(100) assignee_name?: string;
}

@ApiTags('requests')
@Controller('requests')
export class RequestsController {
  constructor(private s: RequestsService) {}
  @Get() @Roles('OWNER', 'TENANT') list(@Me() me: Principal, @Query() q: any) { return this.s.list(me, q); }
  @Post() @Roles('TENANT') create(@Me() me: Principal, @Body() b: CreateRequestDto) { return this.s.create(me, b); }
  @Get(':id') @Roles('OWNER', 'TENANT') get(@Me() me: Principal, @Param('id', ParseIntPipe) id: number) { return this.s.get(me, id); }
  @Post(':id/status') @Roles('OWNER') status(@Me() me: Principal, @Param('id', ParseIntPipe) id: number, @Body() b: StatusDto) { return this.s.changeStatus(me, id, b); }
  @Post(':id/cancel') @Roles('TENANT') cancel(@Me() me: Principal, @Param('id', ParseIntPipe) id: number, @Body() b: CancelDto) { return this.s.cancel(me, id, b); }
  @Post(':id/replies') @Roles('OWNER') reply(@Me() me: Principal, @Param('id', ParseIntPipe) id: number, @Body() b: ReplyDto) { return this.s.reply(me, id, b); }
}
