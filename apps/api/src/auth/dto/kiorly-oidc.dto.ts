import { IsOptional, IsString, MaxLength } from "class-validator";

/** Body DTOs for the Kiorly Passport endpoints: decorated classes so the global whitelist ValidationPipe validates them (max lengths, unknown fields refused). */
export class MarketplaceCallbackDto {
  @IsOptional() @IsString() @MaxLength(4096) code?: string;
  @IsOptional() @IsString() @MaxLength(512) state?: string;
  @IsOptional() @IsString() @MaxLength(2048) iss?: string;
}

export class MarketplaceCompleteDto {
  @IsOptional() @IsString() @MaxLength(512) ticket?: string;
  @IsOptional() @IsString() @MaxLength(32) mfaCode?: string;
}

export class MarketplacePasswordDto {
  @IsOptional() @IsString() @MaxLength(512) password?: string;
}

export class MarketplaceBackchannelDto {
  @IsOptional() @IsString() @MaxLength(16384) logout_token?: string;
}
