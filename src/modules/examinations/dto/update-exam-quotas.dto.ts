import { ApiProperty } from '@nestjs/swagger';
import { ExamTopicCategory } from '@prisma/client';
import { Type } from 'class-transformer';
import { IsArray, IsEnum, IsInt, IsNotEmpty, IsString, Min, ValidateNested } from 'class-validator';

export class ExamQuotaItemDto {
  @ApiProperty({ example: 'CAT-LV' })
  @IsString()
  @IsNotEmpty()
  categoryCode: string;

  @ApiProperty({ enum: ExamTopicCategory, example: ExamTopicCategory.ROAD_SIGNS })
  @IsEnum(ExamTopicCategory)
  topicCategory: ExamTopicCategory;

  @ApiProperty({ example: 10 })
  @IsInt()
  @Min(0)
  questionCount: number;
}

export class UpdateExamQuotasDto {
  @ApiProperty({ type: [ExamQuotaItemDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ExamQuotaItemDto)
  quotas: ExamQuotaItemDto[];
}
