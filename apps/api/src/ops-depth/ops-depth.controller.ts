import { Body, Controller, Get, Headers, HttpCode, Param, Post, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import type { JwtUser } from "../auth/jwt-user";
import { FeatureGuard } from "../feature-flags/feature.guard";
import { RequiresFeature } from "../feature-flags/requires-feature.decorator";
import type { ReferralState } from "../continuity/referral-loop.core";
import type { ExportRow } from "./daily-close.core";
import { OPS_DEPTH_FLAG, OpsDepthDailyCloseService } from "./ops-depth-daily-close.service";
import { OpsDepthTerminalDispatchService, TERMINAL_DISPATCH_FLAG, type TerminalDispatchBody } from "./ops-depth-terminal-dispatch.service";
import { OpsDepthPeriodAdjustmentService, PERIOD_ADJUSTMENT_FLAG } from "./ops-depth-period-adjustment.service";
import { OpsDepthLaunchFixturesService } from "./ops-depth-launch-fixtures.service";
import { OpsDepthMigrationService } from "./ops-depth-migration.service";
import { OpsDepthRecoveryService } from "./ops-depth-recovery.service";
import { OpsDepthReferralService } from "./ops-depth-referral.service";

class CloseBody {
  clinicId!: string;
  day!: string;
  exportRows?: ExportRow[];
}

class ReopenBody extends CloseBody {
  reason!: string;
}

class AdjustmentRefBody {
  type!: "REVENUE_ENTRY" | "BILLING_PAYMENT";
  id!: string;
}

class PostAdjustmentBody {
  clinicId!: string;
  originalDay!: string;
  originalRef!: AdjustmentRefBody;
  amount!: number;
  currency!: string;
  kind!: string;
  reason!: string;
  postingDay?: string;
}

class TerminalDispatchBodyDto implements TerminalDispatchBody {
  dispatchId!: string;
  clinicId!: string;
  shiftId?: string;
  cashierId!: string;
  amountMinor!: number;
  currency!: string;
  deviceId!: string;
  registerId!: string;
  deviceView!: TerminalDispatchBody["deviceView"];
  nowMs?: number;
}

class CsvPreviewBody {
  csvText!: string;
  clinicId?: string;
  existingSourceIds?: string[];
  committedFingerprints?: string[];
  persist?: boolean;
}

class RecoveryIngestBody {
  clinicId?: string;
  events!: Array<{
    id: string;
    transactionId: string;
    eventVersion: number;
    kind: "unused_slot" | "missed_visit" | "unbooked_followup" | "outstanding_balance" | "incomplete_plan";
    eligible?: boolean;
    consent?: boolean;
    potentialMinor?: number;
    bookedMinor?: number;
    collectedMinor?: number;
    cancelledMinor?: number;
    refundedMinor?: number;
    currency?: string;
  }>;
}

class ReferralCreateBody {
  clinicId?: string;
  destinationId!: string;
  patientId?: string;
  serviceCode?: string;
  purpose?: string;
  state?: ReferralState;
}

class ReferralTransitionBody {
  to!: ReferralState;
}

/** V4/V6 ops depth: daily close, migration, recovery, referrals. Writes require clinic.ops_depth_v4. */
@ApiTags("ops-depth")
@ApiBearerAuth("bearer")
@Controller("ops-depth")
@UseGuards(JwtAuthGuard, FeatureGuard)
export class OpsDepthController {
  constructor(
    private readonly dailyClose: OpsDepthDailyCloseService,
    private readonly migration: OpsDepthMigrationService,
    private readonly recovery: OpsDepthRecoveryService,
    private readonly referrals: OpsDepthReferralService,
    private readonly launchFixtures: OpsDepthLaunchFixturesService,
    private readonly periodAdjustments: OpsDepthPeriodAdjustmentService,
    private readonly terminalDispatch: OpsDepthTerminalDispatchService,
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

  @Get("daily-close/reconcile")
  @ApiOperation({ summary: "Read-only: compare a closed day with the ledger now (late arrivals, duplicate candidates); corrections go through dated adjustments" })
  reconcile(@CurrentUser() user: JwtUser, @Query("clinicId") clinicId: string, @Query("day") day: string) {
    return this.dailyClose.reconcile(user, clinicId, day);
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

  @Post("adjustments")
  @HttpCode(200)
  @RequiresFeature(PERIOD_ADJUSTMENT_FLAG)
  @ApiOperation({ summary: "Post a dated adjustment to the OPEN period that corrects an entry of a CLOSED day (never edits the closed day). Idempotency-Key required; same key + same request returns the first entry" })
  postAdjustment(@CurrentUser() user: JwtUser, @Body() body: PostAdjustmentBody, @Headers("idempotency-key") idem?: string) {
    return this.periodAdjustments.post(user, body, idem);
  }

  @Get("adjustments")
  @RequiresFeature(PERIOD_ADJUSTMENT_FLAG)
  @ApiOperation({ summary: "List period adjustments with per-currency totals (finance roles); filter by postedDay, originalDay or a posted range" })
  listAdjustments(
    @CurrentUser() user: JwtUser,
    @Query("clinicId") clinicId: string,
    @Query("postedDay") postedDay?: string,
    @Query("originalDay") originalDay?: string,
    @Query("from") from?: string,
    @Query("to") to?: string,
  ) {
    return this.periodAdjustments.list(user, clinicId, { postedDay, originalDay, from, to });
  }

  @Post("pos/terminal-dispatch/authorize")
  @HttpCode(200)
  @RequiresFeature(TERMINAL_DISPATCH_FLAG)
  @ApiOperation({ summary: "Authorise a payment dispatch to a card terminal: open shift of this clinic held by this cashier, money-desk role, matching identity, clinic access, then device checks. Refusals carry explicit codes and zero provider calls; every decision is audited" })
  authorizeTerminalDispatchCall(@CurrentUser() user: JwtUser, @Body() body: TerminalDispatchBodyDto) {
    return this.terminalDispatch.authorize(user, body);
  }

  @Post("migration/opening-balances/preview")
  @HttpCode(200)
  @ApiOperation({ summary: "Preview opening-balance CSV (quoted fields, strict amounts; never mutates)" })
  previewOpeningBalances(@CurrentUser() user: JwtUser, @Body() body: CsvPreviewBody) {
    if (body.persist) {
      return this.migration.previewOpeningBalancesPersisted(
        user,
        body.csvText ?? "",
        body.existingSourceIds ?? [],
        body.clinicId,
      );
    }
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
  @ApiOperation({ summary: "Dry-run patient migration against DB-committed fingerprints (client hints ignored)" })
  dryRunPatients(@CurrentUser() user: JwtUser, @Body() body: CsvPreviewBody) {
    return this.migration.dryRunPatients(user, body.csvText ?? "", body.committedFingerprints ?? []);
  }

  @Post("migration/patients/commit")
  @HttpCode(200)
  @RequiresFeature(OPS_DEPTH_FLAG)
  @ApiOperation({ summary: "Commit patient migration CSV — materialises Patient rows idempotently (requires clinic.ops_depth_v4)" })
  commitPatients(@CurrentUser() user: JwtUser, @Body() body: CsvPreviewBody) {
    return this.migration.commitPatients(user, body.csvText ?? "", body.committedFingerprints ?? [], body.clinicId);
  }

  @Get("migration/jobs")
  @ApiOperation({ summary: "List recent migration jobs for this tenant" })
  listMigrationJobs(@CurrentUser() user: JwtUser) {
    return this.migration.listJobs(user);
  }

  @Post("migration/jobs/:id/rollback")
  @HttpCode(200)
  @RequiresFeature(OPS_DEPTH_FLAG)
  @ApiOperation({ summary: "Rollback a migration job without deleting later business activity" })
  rollbackMigration(@CurrentUser() user: JwtUser, @Param("id") id: string) {
    return this.migration.rollbackJob(user, id);
  }

  @Get("recovery/dashboard")
  @ApiOperation({ summary: "Provider revenue recovery dashboard (net of refunds)" })
  recoveryDashboard(@CurrentUser() user: JwtUser, @Query("clinicId") clinicId?: string) {
    return this.recovery.dashboard(user, clinicId);
  }

  @Post("recovery/ingest")
  @HttpCode(200)
  @RequiresFeature(OPS_DEPTH_FLAG)
  @ApiOperation({ summary: "Ingest versioned recovery snapshots (order-independent)" })
  recoveryIngest(@CurrentUser() user: JwtUser, @Body() body: RecoveryIngestBody) {
    return this.recovery.ingest(user, body);
  }

  @Get("referrals")
  @ApiOperation({ summary: "List closed-loop referrals" })
  listReferrals(@CurrentUser() user: JwtUser, @Query("clinicId") clinicId?: string) {
    return this.referrals.list(user, clinicId);
  }

  @Post("referrals")
  @HttpCode(200)
  @RequiresFeature(OPS_DEPTH_FLAG)
  @ApiOperation({ summary: "Create a clinical referral" })
  createReferral(@CurrentUser() user: JwtUser, @Body() body: ReferralCreateBody) {
    return this.referrals.create(user, body);
  }

  @Post("referrals/:id/transition")
  @HttpCode(200)
  @RequiresFeature(OPS_DEPTH_FLAG)
  @ApiOperation({ summary: "Advance referral state" })
  transitionReferral(@CurrentUser() user: JwtUser, @Param("id") id: string, @Body() body: ReferralTransitionBody) {
    return this.referrals.transition(user, id, body.to);
  }

  @Post("referrals/:id/revoke-consent")
  @HttpCode(200)
  @ApiOperation({ summary: "Revoke referral consent (always allowed; stops destination access)" })
  revokeReferral(@CurrentUser() user: JwtUser, @Param("id") id: string) {
    return this.referrals.revoke(user, id);
  }

  /** Enterprise Launch V2 — synthetic evaluate endpoints (no DB writes). */
  @Post("fixtures/pharmacy-dispense")
  @HttpCode(200)
  @RequiresFeature(OPS_DEPTH_FLAG)
  @ApiOperation({ summary: "Evaluate FEFO/partial dispense on a synthetic body (no stock mutation)" })
  fixturePharmacy(@CurrentUser() user: JwtUser, @Body() body: Parameters<OpsDepthLaunchFixturesService["evaluatePharmacyDispense"]>[1]) {
    return this.launchFixtures.evaluatePharmacyDispense(user, body);
  }

  @Post("fixtures/pos-devices")
  @HttpCode(200)
  @RequiresFeature(OPS_DEPTH_FLAG)
  @ApiOperation({ summary: "Evaluate POS device picker states (simulator ≠ hardware proof)" })
  fixturePos(@CurrentUser() user: JwtUser, @Body() body: Parameters<OpsDepthLaunchFixturesService["evaluatePosDevices"]>[1]) {
    return this.launchFixtures.evaluatePosDevices(user, body);
  }

  @Post("fixtures/resilience")
  @HttpCode(200)
  @RequiresFeature(OPS_DEPTH_FLAG)
  @ApiOperation({ summary: "Evaluate dependency-outage op outcomes (synthetic)" })
  fixtureResilience(@CurrentUser() user: JwtUser, @Body() body: Parameters<OpsDepthLaunchFixturesService["evaluateResilience"]>[1]) {
    return this.launchFixtures.evaluateResilience(user, body);
  }

  @Post("fixtures/crm-opt-out")
  @HttpCode(200)
  @RequiresFeature(OPS_DEPTH_FLAG)
  @ApiOperation({ summary: "Evaluate marketing opt-out on synthetic consent/queue/ledger" })
  fixtureCrm(@CurrentUser() user: JwtUser, @Body() body: Parameters<OpsDepthLaunchFixturesService["evaluateCrmOptOut"]>[1]) {
    return this.launchFixtures.evaluateCrmOptOut(user, body);
  }

  @Post("fixtures/waiting-estimate")
  @HttpCode(200)
  @RequiresFeature(OPS_DEPTH_FLAG)
  @ApiOperation({ summary: "Evaluate waiting estimate on synthetic samples" })
  fixtureWait(@CurrentUser() user: JwtUser, @Body() body: Parameters<OpsDepthLaunchFixturesService["evaluateWaiting"]>[1]) {
    return this.launchFixtures.evaluateWaiting(user, body);
  }

  @Post("fixtures/integrity")
  @HttpCode(200)
  @RequiresFeature(OPS_DEPTH_FLAG)
  @ApiOperation({ summary: "Evaluate recoveryNetAndDue on synthetic recovery events" })
  fixtureIntegrity(@CurrentUser() user: JwtUser, @Body() body: Parameters<OpsDepthLaunchFixturesService["evaluateIntegrity"]>[1]) {
    return this.launchFixtures.evaluateIntegrity(user, body);
  }

  @Post("fixtures/maker-checker")
  @HttpCode(200)
  @RequiresFeature(OPS_DEPTH_FLAG)
  @ApiOperation({ summary: "Evaluate maker-checker thresholds / approve / invalidate (synthetic)" })
  fixtureMakerChecker(@CurrentUser() user: JwtUser, @Body() body: Parameters<OpsDepthLaunchFixturesService["evaluateMakerChecker"]>[1]) {
    return this.launchFixtures.evaluateMakerChecker(user, body);
  }
}
