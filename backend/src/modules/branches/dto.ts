import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsArray, IsBoolean, IsInt, IsOptional, IsString, Length, Matches, MaxLength, ValidateNested } from 'class-validator';

export class AmenityDto {
  @ApiProperty() @IsString({ message: 'Tên tiện ích phải là chuỗi' }) @Length(1, 100, { message: 'Tên tiện ích 1–100 ký tự' }) name: string;
  @ApiPropertyOptional() @IsOptional() @IsString() description?: string;
}
export class CreateBranchDto {
  @ApiProperty() @Matches(/^[A-Za-z0-9_-]{1,20}$/, { message: 'Mã dãy gồm chữ, số, gạch dưới, gạch ngang, tối đa 20 ký tự' }) code: string;
  @ApiProperty() @IsString() @Length(1, 100, { message: 'Tên dãy 1–100 ký tự' }) name: string;
  @ApiProperty() @IsString({ message: 'Địa chỉ không hợp lệ' }) @Length(1, 300, { message: 'Địa chỉ là bắt buộc' }) address: string;
  @ApiPropertyOptional() @IsOptional() @IsString() contact_name?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(20, { message: 'Số điện thoại tối đa 20 ký tự' }) contact_phone?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() note?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() is_default?: boolean;
  @ApiPropertyOptional({ type: [AmenityDto] }) @IsOptional() @IsArray() @ValidateNested({ each: true }) @Type(() => AmenityDto) amenities?: AmenityDto[];
}
export class UpdateBranchDto {
  @ApiProperty() @IsInt({ message: 'Thiếu version' }) version: number;
  @ApiPropertyOptional() @IsOptional() @Matches(/^[A-Za-z0-9_-]{1,20}$/, { message: 'Mã dãy không hợp lệ' }) code?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(1, 100) name?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(1, 300) address?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() contact_name?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(20) contact_phone?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() note?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() is_default?: boolean;
  @ApiPropertyOptional({ type: [AmenityDto] }) @IsOptional() @IsArray() @ValidateNested({ each: true }) @Type(() => AmenityDto) amenities?: AmenityDto[];
}
