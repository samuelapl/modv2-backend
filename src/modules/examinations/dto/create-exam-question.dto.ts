import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';

export class LocalizedTextDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  en?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  am?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  om?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  ti?: string;
}

export class QuestionOptionDto {
  @ApiProperty({ example: 'A' })
  @IsString()
  @IsIn(['A', 'B', 'C', 'D'])
  id: string;

  @ApiProperty({ type: LocalizedTextDto })
  @ValidateNested()
  @Type(() => LocalizedTextDto)
  text: LocalizedTextDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  imageUrl?: string;
}

export class CreateExamQuestionDto {
  @ApiPropertyOptional({ example: 'Q-SIGN-001' })
  @IsOptional()
  @IsString()
  code?: string;

  @ApiPropertyOptional({ example: 'COMMON' })
  @IsOptional()
  @IsString()
  categoryCode?: string;

  @ApiProperty({ example: 'ROAD_SIGNS' })
  @IsString()
  @IsNotEmpty()
  topicCategory: string;

  @ApiProperty({ type: LocalizedTextDto })
  @ValidateNested()
  @Type(() => LocalizedTextDto)
  questionText: LocalizedTextDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  questionImageUrl?: string;

  @ApiProperty({ type: [QuestionOptionDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => QuestionOptionDto)
  options: QuestionOptionDto[];

  @ApiProperty({ example: 'A' })
  @IsString()
  @IsIn(['A', 'B', 'C', 'D'])
  correctOptionId: string;

  @ApiPropertyOptional({ enum: ['LIST', 'GRID'], default: 'LIST' })
  @IsOptional()
  @IsString()
  @IsIn(['LIST', 'GRID'])
  optionLayout?: string;

  @ApiPropertyOptional({ type: LocalizedTextDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => LocalizedTextDto)
  explanation?: LocalizedTextDto;

  @ApiPropertyOptional({ default: 20 })
  @IsOptional()
  @IsInt()
  @Min(1)
  points?: number;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
