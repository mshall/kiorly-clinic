import { Body, Controller, Get, Post, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import type { JwtUser } from "../auth/jwt-user";
import { ArrayMaxSize, ArrayMinSize, IsArray, IsString, Matches, ValidateNested } from "class-validator";
import { Type } from "class-transformer";
import { Lenient } from "../common/lenient-dto";
import type { Baseline } from "./audit-integrity";
import { AuditDigestService } from "./audit-digest.service";
import { AuditIntegrityService } from "./audit-integrity.service";

class BaselineDayDto {
  @IsString() @Matches(/^\d{4}-\d{2}-\d{2}$/) day!: string;
  @IsString() @Matches(/^[0-9a-f]{64}$/) digest!: string;
}

@Lenient()
export class AuditIntegrityVerifyDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(4000) @ValidateNested({ each: true }) @Type(() => BaselineDayDto) baseline!: BaselineDayDto[];
}

/** E48: read-only audit-log tamper evidence for the caller's organisation. ON by default, 404 only when AUDIT_INTEGRITY_ENABLED=false; administrators only. */
@ApiTags("admin")
@ApiBearerAuth("bearer")
@Controller("admin/audit-integrity")
@UseGuards(JwtAuthGuard)
export class AuditIntegrityController {
  constructor(private readonly svc: AuditIntegrityService, private readonly digests: AuditDigestService) {}

  @Get()
  @ApiOperation({ summary: "E48: hash-chain fingerprint of this organisation's audit log (day digests to store outside the database)" })
  fingerprint(@CurrentUser() user: JwtUser) {
    return this.svc.verifyForUser(user);
  }

  @Get("stored")
  @ApiOperation({ summary: "E48: compare the audit log with the daily digests in the external store (S3 or file); also returns the last scheduled run. Read-only." })
  async stored(@CurrentUser() user: JwtUser) {
    const tenantId = await this.svc.verifyForUserTenant(user);
    return this.digests.verifyAgainstStore(tenantId);
  }

  @Post("verify")
  @ApiOperation({ summary: "E48: compare the audit log with day digests stored earlier; read-only (POST only to carry the baseline in the body)" })
  verify(@CurrentUser() user: JwtUser, @Body() body: AuditIntegrityVerifyDto) {
    return this.svc.verifyForUser(user, body.baseline as Baseline);
  }
}
