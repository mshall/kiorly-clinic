-- D-FIN-PERIOD-CLOSE-1 U2 (Clinic adapter), own prefix 2027123155xxxx. Strictly additive:
-- ten new tenant-scoped tables, their indexes, and append-only triggers. No existing table, column, constraint or row is altered;
-- no backfill rewrites history. OpsDailyClose keeps its columns and stays authoritative for the day (dual-write into AccountingPeriod).
-- Every existing posted-money table trigger stays held until the documented purge path exists (design 5.3 step 3).

-- ---------------------------------------------------------------------------------------------------- tables
CREATE TABLE "AccountingPolicy" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "ledgerId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "guardMode" TEXT NOT NULL DEFAULT 'SHADOW',
    "materialityMinorByCurrency" JSONB NOT NULL DEFAULT '{}',
    "exceptableChecks" JSONB NOT NULL DEFAULT '[]',
    "blockingWarnChecks" JSONB NOT NULL DEFAULT '[]',
    "reopenMaxHours" INTEGER,
    "requireSecondApproverKinds" JSONB NOT NULL DEFAULT '{}',
    "wholePeriodScopeKinds" JSONB NOT NULL DEFAULT '[]',
    "mfaMaxAgeSeconds" INTEGER,
    "approvalThresholdMinorByCurrency" JSONB NOT NULL DEFAULT '{}',
    "adjustmentKindsRequiringApproval" JSONB NOT NULL DEFAULT '[]',
    "autoSoftClose" BOOLEAN NOT NULL DEFAULT false,
    "schedule" JSONB NOT NULL DEFAULT '{}',
    "countryPolicyRef" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AccountingPolicy_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "AccountingPolicy_guardMode_check" CHECK ("guardMode" IN ('SHADOW', 'ENFORCE'))
);
CREATE UNIQUE INDEX "AccountingPolicy_tenantId_ledgerId_version_key" ON "AccountingPolicy"("tenantId", "ledgerId", "version");
CREATE INDEX "AccountingPolicy_tenantId_ledgerId_status_idx" ON "AccountingPolicy"("tenantId", "ledgerId", "status");

CREATE TABLE "FiscalCalendar" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "ledgerId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "effectiveFrom" TEXT NOT NULL,
    "timezone" TEXT NOT NULL,
    "yearStartMonth" INTEGER,
    "yearStartDay" INTEGER,
    "pattern" TEXT NOT NULL,
    "patternJson" JSONB NOT NULL DEFAULT '{}',
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "FiscalCalendar_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "FiscalCalendar_tenantId_ledgerId_version_key" ON "FiscalCalendar"("tenantId", "ledgerId", "version");
CREATE INDEX "FiscalCalendar_tenantId_ledgerId_status_idx" ON "FiscalCalendar"("tenantId", "ledgerId", "status");

CREATE TABLE "AccountingPeriod" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "ledgerId" TEXT NOT NULL,
    "branchId" TEXT,
    "branchKey" TEXT NOT NULL DEFAULT '',
    "kind" TEXT NOT NULL,
    "calendarVersion" INTEGER,
    "label" TEXT NOT NULL,
    "localStart" TEXT NOT NULL,
    "localEnd" TEXT NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "timeZone" TEXT NOT NULL,
    "parentPeriodId" TEXT,
    "parentLabel" TEXT,
    "state" TEXT NOT NULL DEFAULT 'OPEN',
    "version" INTEGER NOT NULL DEFAULT 1,
    "reopenCount" INTEGER NOT NULL DEFAULT 0,
    "lockedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AccountingPeriod_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "AccountingPeriod_kind_check" CHECK ("kind" IN ('DAILY_OPERATIONAL', 'MONTH', 'QUARTER', 'FISCAL_YEAR', 'CUSTOM')),
    CONSTRAINT "AccountingPeriod_state_check" CHECK ("state" IN ('OPEN', 'SOFT_CLOSED', 'UNDER_REVIEW', 'HARD_CLOSED', 'REOPEN_REQUESTED', 'REOPENED', 'RECLOSED')),
    CONSTRAINT "AccountingPeriod_span_check" CHECK ("startsAt" < "endsAt" AND "localStart" < "localEnd")
);
CREATE UNIQUE INDEX "AccountingPeriod_tenantId_ledgerId_branchKey_kind_localStart_key" ON "AccountingPeriod"("tenantId", "ledgerId", "branchKey", "kind", "localStart");
CREATE INDEX "AccountingPeriod_tenantId_ledgerId_kind_startsAt_idx" ON "AccountingPeriod"("tenantId", "ledgerId", "kind", "startsAt");
CREATE INDEX "AccountingPeriod_tenantId_ledgerId_state_idx" ON "AccountingPeriod"("tenantId", "ledgerId", "state");
CREATE INDEX "AccountingPeriod_tenantId_parentPeriodId_idx" ON "AccountingPeriod"("tenantId", "parentPeriodId");

CREATE TABLE "PeriodTransition" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "ledgerId" TEXT NOT NULL,
    "periodId" TEXT,
    "kind" TEXT,
    "event" TEXT NOT NULL,
    "fromState" TEXT,
    "toState" TEXT,
    "decision" TEXT NOT NULL,
    "code" TEXT,
    "actorId" TEXT NOT NULL,
    "actorRole" TEXT NOT NULL,
    "reason" TEXT,
    "idempotencyKey" TEXT,
    "requestFingerprint" TEXT,
    "version" INTEGER NOT NULL,
    "seq" INTEGER NOT NULL,
    "readinessRunId" TEXT,
    "approvalId" TEXT,
    "requestId" TEXT,
    "writeSite" TEXT,
    "mode" TEXT,
    "hashPrev" TEXT NOT NULL,
    "hash" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PeriodTransition_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "PeriodTransition_decision_check" CHECK ("decision" IN ('ALLOWED', 'REFUSED', 'WOULD_REFUSE')),
    CONSTRAINT "PeriodTransition_actorId_check" CHECK (length(btrim("actorId")) > 0)
);
CREATE UNIQUE INDEX "PeriodTransition_tenantId_ledgerId_seq_key" ON "PeriodTransition"("tenantId", "ledgerId", "seq");
CREATE INDEX "PeriodTransition_tenantId_ledgerId_idempotencyKey_idx" ON "PeriodTransition"("tenantId", "ledgerId", "idempotencyKey");
CREATE INDEX "PeriodTransition_periodId_idx" ON "PeriodTransition"("periodId");
CREATE INDEX "PeriodTransition_tenantId_ledgerId_createdAt_idx" ON "PeriodTransition"("tenantId", "ledgerId", "createdAt");

CREATE TABLE "PeriodCloseRun" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "ledgerId" TEXT NOT NULL,
    "periodId" TEXT NOT NULL,
    "checksJson" JSONB NOT NULL,
    "totalsByCurrencyJson" JSONB NOT NULL,
    "inputFingerprint" TEXT NOT NULL,
    "canFinalise" BOOLEAN NOT NULL,
    "reason" TEXT,
    "preparedBy" TEXT NOT NULL,
    "preparedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PeriodCloseRun_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "PeriodCloseRun_tenantId_periodId_preparedAt_idx" ON "PeriodCloseRun"("tenantId", "periodId", "preparedAt");

CREATE TABLE "PeriodException" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "ledgerId" TEXT NOT NULL,
    "periodId" TEXT NOT NULL,
    "closeRunId" TEXT NOT NULL,
    "checkId" TEXT NOT NULL,
    "currency" TEXT NOT NULL,
    "amountMinor" BIGINT NOT NULL,
    "justification" TEXT NOT NULL,
    "acceptedBy" TEXT NOT NULL,
    "acceptedRole" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PeriodException_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "PeriodException_tenantId_periodId_idx" ON "PeriodException"("tenantId", "periodId");
CREATE INDEX "PeriodException_closeRunId_idx" ON "PeriodException"("closeRunId");

CREATE TABLE "PeriodReopenRequest" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "ledgerId" TEXT NOT NULL,
    "periodId" TEXT NOT NULL,
    "requestedBy" TEXT NOT NULL,
    "requestedRole" TEXT NOT NULL,
    "reasonCode" TEXT NOT NULL,
    "reasonText" TEXT NOT NULL,
    "scopeJson" JSONB NOT NULL,
    "windowStart" TIMESTAMP(3) NOT NULL,
    "windowEnd" TIMESTAMP(3) NOT NULL,
    "expectedEffectJson" JSONB,
    "evidenceRef" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "approvalsJson" JSONB NOT NULL DEFAULT '[]',
    "approvedBy" TEXT,
    "approvedAt" TIMESTAMP(3),
    "stepUpEvidence" JSONB,
    "reconcileRunId" TEXT,
    "reclosedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PeriodReopenRequest_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "PeriodReopenRequest_window_check" CHECK ("windowEnd" > "windowStart")
);
CREATE INDEX "PeriodReopenRequest_tenantId_periodId_status_idx" ON "PeriodReopenRequest"("tenantId", "periodId", "status");

CREATE TABLE "PeriodAdjustmentLink" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "ledgerId" TEXT NOT NULL,
    "adjustmentId" TEXT NOT NULL,
    "originalRefType" TEXT NOT NULL,
    "originalRefId" TEXT NOT NULL,
    "originalPeriodId" TEXT,
    "postedPeriodId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PeriodAdjustmentLink_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PeriodAdjustmentLink_tenantId_adjustmentId_key" ON "PeriodAdjustmentLink"("tenantId", "adjustmentId");
CREATE INDEX "PeriodAdjustmentLink_tenantId_postedPeriodId_idx" ON "PeriodAdjustmentLink"("tenantId", "postedPeriodId");

CREATE TABLE "PeriodClosedFigures" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "ledgerId" TEXT NOT NULL,
    "periodId" TEXT NOT NULL,
    "closeVersion" INTEGER NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "figuresJson" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PeriodClosedFigures_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PeriodClosedFigures_tenantId_periodId_closeVersion_key" ON "PeriodClosedFigures"("tenantId", "periodId", "closeVersion");
CREATE INDEX "PeriodClosedFigures_tenantId_periodId_idx" ON "PeriodClosedFigures"("tenantId", "periodId");

CREATE TABLE "CountryAccountingPolicy" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "countryCode" TEXT NOT NULL,
    "parameter" TEXT NOT NULL,
    "valueJson" JSONB,
    "status" TEXT NOT NULL DEFAULT 'UNVALIDATED',
    "validatedBy" TEXT,
    "evidenceRef" TEXT,
    "validFrom" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CountryAccountingPolicy_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "CountryAccountingPolicy_status_check" CHECK ("status" IN ('UNVALIDATED', 'VALIDATED'))
);
CREATE UNIQUE INDEX "CountryAccountingPolicy_tenantId_countryCode_parameter_key" ON "CountryAccountingPolicy"("tenantId", "countryCode", "parameter");
CREATE INDEX "CountryAccountingPolicy_tenantId_countryCode_idx" ON "CountryAccountingPolicy"("tenantId", "countryCode");

-- ---------------------------------------------------------------------------------------------------- append-only history
CREATE OR REPLACE FUNCTION "prevent_accounting_period_history_mutation"() RETURNS trigger AS $$
BEGIN
    RAISE EXCEPTION 'APPEND_ONLY: % row cannot be %', TG_TABLE_NAME, TG_OP USING ERRCODE = 'P0001';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "PeriodTransition_append_only" BEFORE UPDATE OR DELETE ON "PeriodTransition" FOR EACH ROW EXECUTE FUNCTION "prevent_accounting_period_history_mutation"();
CREATE TRIGGER "PeriodCloseRun_append_only" BEFORE UPDATE OR DELETE ON "PeriodCloseRun" FOR EACH ROW EXECUTE FUNCTION "prevent_accounting_period_history_mutation"();
CREATE TRIGGER "PeriodClosedFigures_append_only" BEFORE UPDATE OR DELETE ON "PeriodClosedFigures" FOR EACH ROW EXECUTE FUNCTION "prevent_accounting_period_history_mutation"();
-- W432 RevenueAmendmentHistory gains no column and no data change; it becomes append-only at the database (design A-11).
CREATE TRIGGER "RevenueAmendmentHistory_append_only" BEFORE UPDATE OR DELETE ON "RevenueAmendmentHistory" FOR EACH ROW EXECUTE FUNCTION "prevent_accounting_period_history_mutation"();
