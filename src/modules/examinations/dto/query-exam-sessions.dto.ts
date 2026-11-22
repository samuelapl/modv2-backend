import { ApiPropertyOptional } from '@nestjs/swagger';
import { ExamSessionStatus } from '@prisma/client';
import { Type } from 'class-transformer';
import { IsEnum, IsNumber, IsOptional, IsString, Min } from 'class-validator';

export class QueryExamSessionsDto {
  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  limit?: number = 20;

  @ApiPropertyOptional({ enum: ExamSessionStatus })
  @IsOptional()
  @IsEnum(ExamSessionStatus)
  status?: ExamSessionStatus;

  @ApiPropertyOptional({ description: 'Filter by vehicle category code' })
  @IsOptional()
  @IsString()
  categoryCode?: string;

  @ApiPropertyOptional({ description: 'Search service number or driver full name' })
  @IsOptional()
  @IsString()
  search?: string;
}
