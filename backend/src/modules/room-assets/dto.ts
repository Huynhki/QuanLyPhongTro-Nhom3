import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, Length, Matches, Min, ValidateNested } from 'class-validator';

export class CreateAssetDto {
  @ApiProperty() @IsString() @Length(1, 100, { message: 'Tên tài sản 1–100 ký tự' }) name: string;
  @ApiProperty() @IsInt({ message: 'Số lượng phải là số nguyên' }) @Min(1, { message: 'Số lượng tối thiểu là 1' }) quantity: number;
  @ApiPropertyOptional() @IsOptional() @IsString() condition_note?: string;
}
export class UpdateAssetDto {
  @ApiProperty() @IsInt({ message: 'Thiếu version' }) version: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(1, 100) name?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1, { message: 'Số lượng tối thiểu là 1' }) quantity?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() condition_note?: string;
  @ApiPropertyOptional({ description: 'true = ngừng sử dụng, false = dùng lại' }) @IsOptional() @IsBoolean() discontinued?: boolean;
}
export class HandoverItemDto {
  @ApiPropertyOptional() @IsOptional() @IsInt() asset_id?: number;
  @ApiProperty() @IsString() @Length(1, 100) asset_name: string;
  @ApiProperty() @IsInt() @Min(1) quantity: number;
  @ApiProperty() @IsString({ message: 'Tình trạng là bắt buộc' }) @Length(1, 500) condition_text: string;
}
export class CreateHandoverDto {
  @ApiProperty() @IsInt({ message: 'Hợp đồng không hợp lệ' }) contract_id: number;
  @ApiProperty({ enum: ['nhan_phong', 'tra_phong'] }) @IsIn(['nhan_phong', 'tra_phong'], { message: 'Loại biên bản không hợp lệ' }) kind: string;
  @ApiProperty() @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Ngày bàn giao dạng yyyy-MM-dd' }) handover_date: string;
  @ApiPropertyOptional() @IsOptional() @IsString() general_note?: string;
  @ApiPropertyOptional({ enum: ['nhap', 'da_xac_nhan'] }) @IsOptional() @IsIn(['nhap', 'da_xac_nhan']) status?: string;
  @ApiPropertyOptional({ type: [HandoverItemDto], description: 'Bỏ trống = chụp danh mục tài sản đang dùng' }) @IsOptional() @IsArray() @ValidateNested({ each: true }) @Type(() => HandoverItemDto) items?: HandoverItemDto[];
}
