import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';

export class RecordViolationDto {
  @ApiPropertyOptional({ description: 'Violation trigger reason (e.g. TAB_SWITCH, FULLSCREEN_EXIT, BLUR)', example: 'TAB_SWITCH' })
  @IsOptional()
  @IsString()
  reason?: string;
}
