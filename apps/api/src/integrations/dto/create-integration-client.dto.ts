import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IntegrationScope } from "@prisma/client";
import { ArrayNotEmpty, IsArray, IsEnum, IsOptional, IsString, MaxLength } from "class-validator";

export class CreateIntegrationClientDto {
  @ApiProperty({ example: "Patient portal — production" })
  @IsString()
  @MaxLength(120)
  name!: string;

  @ApiPropertyOptional({
    enum: IntegrationScope,
    isArray: true,
    default: ["APPOINTMENTS_READ", "APPOINTMENTS_WRITE"],
  })
  @IsOptional()
  @IsArray()
  @ArrayNotEmpty()
  @IsEnum(IntegrationScope, { each: true })
  scopes?: IntegrationScope[];

  @ApiPropertyOptional({
    description:
      'Clinic ids this integration client may access. Omitted or [] means NO clinic access (fail closed, D-50). ' +
      'Send ["*"] to explicitly grant every active clinic in the organization (tenant-wide administrators only).',
    type: [String],
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  allowedClinicIds?: string[];
}
