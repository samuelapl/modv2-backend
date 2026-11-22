import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsNotEmpty, IsOptional, IsString, IsUUID } from 'class-validator';

export class SaveSessionAnswerDto {
  @ApiProperty({ description: 'Question ID' })
  @IsUUID()
  @IsNotEmpty()
  questionId: string;

  @ApiPropertyOptional({ description: 'Selected option key ("A", "B", "C", "D") or null if cleared', example: 'A' })
  @IsOptional()
  @IsString()
  selectedOptionId?: string | null;

  @ApiPropertyOptional({ description: 'Flagged for review by candidate', example: false })
  @IsOptional()
  @IsBoolean()
  isFlagged?: boolean;
}
