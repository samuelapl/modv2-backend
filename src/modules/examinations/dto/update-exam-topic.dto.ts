import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';
import { LocalizedTopicTextDto } from './create-exam-topic.dto';

export class UpdateExamTopicDto {
  @ApiPropertyOptional({ type: LocalizedTopicTextDto })
  @IsObject()
  @IsOptional()
  @ValidateNested()
  @Type(() => LocalizedTopicTextDto)
  name?: LocalizedTopicTextDto;

  @ApiPropertyOptional({ type: LocalizedTopicTextDto })
  @IsObject()
  @IsOptional()
  @ValidateNested()
  @Type(() => LocalizedTopicTextDto)
  description?: LocalizedTopicTextDto;

  @ApiPropertyOptional({ example: 'ShieldAlert' })
  @IsString()
  @IsOptional()
  icon?: string;

  @ApiPropertyOptional({ example: 'sky' })
  @IsString()
  @IsOptional()
  color?: string;

  @ApiPropertyOptional({ example: 5 })
  @IsInt()
  @Min(0)
  @IsOptional()
  order?: number;

  @ApiPropertyOptional({ example: true })
  @IsBoolean()
  @IsOptional()
  isActive?: boolean;
}
