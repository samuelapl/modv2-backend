import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsNotEmpty, IsNumber, IsOptional, IsString, IsUUID, Max, Min } from 'class-validator';

export class StartExamSessionDto {
  @ApiPropertyOptional({ description: 'Military service number (e.g. MOD-123456)', example: 'MOD-123456' })
  @IsOptional()
  @IsString()
  serviceNumber?: string;

  @ApiPropertyOptional({ description: 'Driver profile ID if service number is not supplied' })
  @IsOptional()
  @IsUUID()
  driverProfileId?: string;

  @ApiPropertyOptional({ description: 'Specific application ID if candidate has multiple' })
  @IsOptional()
  @IsUUID()
  applicationId?: string;

  @ApiPropertyOptional({ description: 'Vehicle category code to be examined (e.g. CAT-LV, CAT-HV, etc.)', example: 'CAT-LV' })
  @IsOptional()
  @IsString()
  categoryCode?: string;

  @ApiPropertyOptional({ description: 'Session time limit in minutes (default 45)', example: 45 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(10)
  @Max(180)
  durationMinutes?: number;
}
