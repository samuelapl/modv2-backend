import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsArray, IsInt, IsNotEmpty, IsOptional, IsString, Max, Min, ValidateNested } from 'class-validator';

export class ExamQuotaItemDto {
  @ApiProperty({ example: 'CAT-LV' })
  @IsString()
  @IsNotEmpty()
  categoryCode: string;

  @ApiProperty({ example: 'ROAD_SIGNS' })
  @IsString()
  @IsNotEmpty()
  topicCategory: string;

  @ApiProperty({ example: 25, description: 'Percentage of exam questions allocated to this topic (0-100)' })
  @IsInt()
  @Min(0)
  @Max(100)
  percentage: number;

  @ApiPropertyOptional({ example: 10 })
  @IsInt()
  @Min(0)
  @IsOptional()
  questionCount?: number;
}

export class UpdateExamQuotasDto {
  @ApiPropertyOptional({ example: 'COMMON' })
  @IsString()
  @IsOptional()
  categoryCode?: string;

  @ApiProperty({ type: [ExamQuotaItemDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ExamQuotaItemDto)
  quotas: ExamQuotaItemDto[];
}
