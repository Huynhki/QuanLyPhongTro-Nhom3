import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { IsEmail, IsIn, IsInt, IsOptional, IsString, Length, Matches, ValidateIf } from 'class-validator';

const ID_TYPES = ['cccd', 'cmnd', 'ho_chieu', 'khac'];
export class CreateTenantDto {
  @ApiProperty() @IsString() @Length(1, 100, { message: 'Họ tên 1–100 ký tự' }) full_name: string;
  @ApiPropertyOptional() @IsOptional() @Matches(/^(19|[2-9]\d)\d{2}-\d{2}-\d{2}$/, { message: 'Ngày sinh dạng yyyy-MM-dd, không trước năm 1900' }) date_of_birth?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() hometown?: string;
  @ApiPropertyOptional({ enum: ID_TYPES }) @IsOptional() @IsIn(ID_TYPES, { message: 'Loại giấy tờ không hợp lệ' }) id_type?: string;
  @ApiPropertyOptional() @ValidateIf((o) => o.id_number != null) @IsString() @Length(5, 20, { message: 'Số giấy tờ 5–20 ký tự' }) id_number?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(6, 20, { message: 'Số điện thoại 6–20 ký tự' }) phone?: string;
  @ApiPropertyOptional() @IsOptional() @IsEmail({}, { message: 'Email không hợp lệ' }) email?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() relative_contact?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() note?: string;
}
export class UpdateTenantDto extends PartialType(CreateTenantDto) {
  @ApiProperty() @IsInt({ message: 'Thiếu version' }) version: number;
}
