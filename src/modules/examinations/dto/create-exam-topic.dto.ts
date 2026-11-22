import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  Min,
  ValidateNested,
} from 'class-validator';

export class LocalizedTopicTextDto {
  @ApiProperty({ example: 'Night Operations' })
  @IsString()
  @IsNotEmpty()
  en: string;

  @ApiPropertyOptional({ example: 'የሌሊት ክንውኖች' })
  @IsString()
  @IsOptional()
  am?: string;

  @ApiPropertyOptional({ example: 'Hojiiwwan Halkan' })
  @IsString()
  @IsOptional()
  om?: string;

  @ApiPropertyOptional({ example: 'ናይ ለይቲ ስርሒታት' })
  @IsString()
  @IsOptional()
  ti?: string;
}

export class CreateExamTopicDto {
  @ApiProperty({ example: 'NIGHT_OPERATIONS', description: 'Unique uppercase topic code' })
  @IsString()
  @IsNotEmpty()
  @Matches(/^[A-Z0-9_-]{2,32}$/, {
    message: 'Topic code must be 2-32 uppercase alphanumeric characters with hyphens or underscores',
  })
  code: string;

  @ApiProperty({ type: LocalizedTopicTextDto })
  @IsObject()
  @ValidateNested()
  @Type(() => LocalizedTopicTextDto)
  name: LocalizedTopicTextDto;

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
