import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateNested,
} from "class-validator";
import { Lenient } from "../../common/lenient-dto";

const DATA_TYPES = ["BOOKING", "RESULTS", "INVOICES", "PRIVATE_NOTES"] as const;

@Lenient()
export class FamilyDelegationBodyDto {
  @ApiProperty()
  @IsString()
  @MaxLength(60)
  id!: string;

  @ApiProperty()
  @IsString()
  @MaxLength(60)
  patientId!: string;

  @ApiProperty()
  @IsString()
  @MaxLength(60)
  delegateUserId!: string;

  @ApiProperty({ isArray: true, enum: DATA_TYPES })
  @IsArray()
  @ArrayMaxSize(8)
  @IsIn(DATA_TYPES, { each: true })
  purposes!: Array<(typeof DATA_TYPES)[number]>;

  @ApiProperty()
  @IsInt()
  @Min(0)
  expiresAtMs!: number;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsInt()
  @Min(0)
  revokedAtMs?: number | null;
}

@Lenient()
export class FamilyDelegationPreviewBodyDto {
  @ApiPropertyOptional({ type: FamilyDelegationBodyDto, nullable: true })
  @IsOptional()
  @ValidateNested()
  @Type(() => FamilyDelegationBodyDto)
  delegation?: FamilyDelegationBodyDto | null;

  @ApiProperty({ enum: DATA_TYPES })
  @IsIn(DATA_TYPES)
  dataType!: (typeof DATA_TYPES)[number];

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  nowMs?: number;
}
