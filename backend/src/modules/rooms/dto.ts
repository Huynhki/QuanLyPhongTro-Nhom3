import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsInt, IsNumber, IsOptional, IsString, Length, Max, Min } from 'class-validator';

export class CreateRoomDto {
  @ApiProperty() @IsInt({ message: 'Dãy trọ không hợp lệ' }) branch_id: number;
  @ApiProperty() @IsString() @Length(1, 20, { message: 'Mã phòng 1–20 ký tự' }) code: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(-5, { message: 'Số tầng không hợp lệ' }) @Max(100) floor_no?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() room_type?: string;
  @ApiProperty() @IsNumber({}, { message: 'Diện tích phải là số' }) @Min(0.01, { message: 'Diện tích phải lớn hơn 0' }) area_m2: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0, { message: 'Giá niêm yết không được âm' }) list_price?: number;
  @ApiProperty() @IsInt({ message: 'Sức chứa phải là số nguyên' }) @Min(1, { message: 'Sức chứa tối thiểu là 1' }) capacity: number;
  @ApiPropertyOptional() @IsOptional() @IsString() description?: string;
}
export class UpdateRoomDto {
  @ApiProperty() @IsInt({ message: 'Thiếu version' }) version: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(1, 20) code?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() floor_no?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() room_type?: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0.01, { message: 'Diện tích phải lớn hơn 0' }) area_m2?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0, { message: 'Giá niêm yết không được âm' }) list_price?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1, { message: 'Sức chứa tối thiểu là 1' }) capacity?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() description?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() under_maintenance?: boolean;
}
