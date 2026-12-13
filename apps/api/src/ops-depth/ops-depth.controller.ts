import { Body, Controller, Get, HttpCode, Post, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import type { JwtUser } from "../auth/jwt-user";
import { FeatureGuard } from "../feature-flags/feature.guard";
import { RequiresFeature } from "../feature-flags/requires-feature.decorator";
import type { ExportRow } from "./daily-close.core";
import { OPS_DEPTH_FLAG, OpsDepthDailyCloseService } from "./ops-depth-daily-close.service";
import { OpsDepthMigrationService } from "./ops-depth-migration.service";

class CloseBody {
  clinicId!: string;
  day!: string;
  exportRows?: ExportRow[];
}

class ReopenBody extends CloseBody {
  reason!: string;
}

class CsvPreviewBody {
  csvText!: string;
  existingSourceIds?: string[];
  committedFingerprints?: string[];
}

/** V4/V6 ops depth: daily close + Migration Center preview. Writes require clinic.ops_depth_v4 (launch-locked OFF). */
@ApiTags("ops-depth")
@ApiBearerAuth("bearer")
@Controller("ops-depth")
@UseGuards(JwtAuthGuard, FeatureGuard)
export class OpsDepthController {
  constructor(
    private readonly dailyClose: OpsDepthDailyCloseService,
    private readonly migration: OpsDepthMigrationService,
  ) {}

  @Get("status")
  @ApiOperation({ summary: "Whether clinic.ops_depth_v4 is enabled for this organisation" })
  status(@CurrentUser() user: JwtUser) {
    return this.dailyClose.status(user);
  }

  @Get("daily-close/preview")
  @ApiOperation({ summary: "Ledger row counts and whether the day is already closed (finance roles)" })
  preview(@CurrentUser() user: JwtUser, @Query("clinicId") clinicId: string, @Query("day") day: string) {
    return this.dailyClose.preview(user, clinicId, day);
  }

  @Post("daily-close/close")
  @HttpCode(200)
  @RequiresFeature(OPS_DEPTH_FLAG)
  @ApiOperation({ summary: "Close the day after export reconciles to the revenue ledger" })
  close(@CurrentUser() user: JwtUser, @Body() body: CloseBody) {
    return this.dailyClose.close(user, body.clinicId, body.day, body.exportRows);
  }

  @Post("daily-close/reopen")
  @HttpCode(200)
  @RequiresFeature(OPS_DEPTH_FLAG)
  @ApiOperation({ summary: "Reopen with a reason after figures changed; export must reconcile again" })
  reopen(@CurrentUser() user: JwtUser, @Body() body: ReopenBody) {
    return this.dailyClose.reopen(user, body.clinicId, body.day, body.reason, body.exportRows);
  }

  @Post("migration/opening-balances/preview")
  @HttpCode(200)
  @ApiOperation({ summary: "Preview opening-balance CSV (quoted fields, strict amounts; never mutates)" })
  previewOpeningBalances(@CurrentUser() user: JwtUser, @Body() body: CsvPreviewBody) {
    return this.migration.previewOpeningBalances(user, body.csvText ?? "", body.existingSourceIds ?? []);
  }

  @Post("migration/patients/preview")
  @HttpCode(200)
  @ApiOperation({ summary: "Preview patient migration CSV (side-effect free)" })
  previewPatients(@CurrentUser() user: JwtUser, @Body() body: CsvPreviewBody) {
    return this.migration.previewPatients(user, body.csvText ?? "");
  }

  @Post("migration/patients/dry-run")
  @HttpCode(200)
  @ApiOperation({ summary: "Dry-run patient migration against committed fingerprints" })
  dryRunPatients(@CurrentUser() user: JwtUser, @Body() body: CsvPreviewBody) {
    return this.migration.dryRunPatients(user, body.csvText ?? "", body.committedFingerprints ?? []);
  }

  @Post("migration/patients/commit")
  @HttpCode(200)
  @RequiresFeature(OPS_DEPTH_FLAG)
  @ApiOperation({ summary: "Commit patient migration fingerprints (requires clinic.ops_depth_v4)" })
  commitPatients(@CurrentUser() user: JwtUser, @Body() body: CsvPreviewBody) {
    return this.migration.commitPatients(user, body.csvText ?? "", body.committedFingerprints ?? []);
  }
}