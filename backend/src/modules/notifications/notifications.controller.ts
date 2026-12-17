import { Body, Controller, Get, Param, ParseIntPipe, Post, Query } from '@nestjs/common';
import { ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsIn, IsInt, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { Me, Roles, Principal } from '../../platform/auth';
import { NotificationsService } from './notifications.service';

class ComposeDto {
  @ApiProperty() @IsString() @MinLength(1, { message: 'Tiêu đề không được để trống.' }) @MaxLength(150, { message: 'Tiêu đề tối đa 150 ký tự.' }) title!: string;
  @ApiProperty() @IsString() @MinLength(1, { message: 'Nội dung không được để trống.' }) @MaxLength(5000, { message: 'Nội dung tối đa 5000 ký tự.' }) body!: string;
  @ApiProperty({ enum: ['tai_khoan', 'phong', 'day', 'tat_ca'] }) @IsIn(['tai_khoan', 'phong', 'day', 'tat_ca'], { message: 'Đối tượng nhận không hợp lệ.' }) audience_type!: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() audience_account_id?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() audience_room_id?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() audience_branch_id?: number;
}

@ApiTags('notifications')
@Controller()
export class NotificationsController {
  constructor(private s: NotificationsService) {}
  @Get('notifications') @Roles('OWNER') list(@Me() me: Principal, @Query() q: any) { return this.s.listSent(me, q); }
  @Post('notifications') @Roles('OWNER') compose(@Me() me: Principal, @Body() b: ComposeDto) { return this.s.compose(me, b); }
  @Post('notifications/run-reminders') @Roles('OWNER') run(@Me() me: Principal) { return this.s.runManual(me); }
  @Get('my/notifications') @Roles('OWNER', 'TENANT') mine(@Me() me: Principal, @Query() q: any) { return this.s.mine(me, q); }
  @Get('my/notifications/unread-count') @Roles('OWNER', 'TENANT') unread(@Me() me: Principal) { return this.s.unread(me); }
  @Post('my/notifications/:id/read') @Roles('OWNER', 'TENANT') read(@Me() me: Principal, @Param('id', ParseIntPipe) id: number) { return this.s.markRead(me, id); }
}
