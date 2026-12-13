import { ForbiddenException, Injectable } from "@nestjs/common";
import { UserRole } from "@prisma/client";
import type { JwtUser } from "../auth/jwt-user";
import { effectiveRoles } from "../common/effective-roles";
import { parseCsv, preview, type ImportReport } from "../import/csv-import.core";
import {
  commitImport,
  dryRunImport,
  previewImport,
  type ImportPlan,
  type TenantImportState,
  V5_MIGRATION_RECOVERY_FLAG,
} from "./csv-import-preview.core";
import { FeatureFlagsService } from "../feature-flags/feature-flags-public";
import { OPS_DEPTH_FLAG } from "./ops-depth-daily-close.service";

const IMPORT_ROLES: readonly string[] = [UserRole.GROUP_ADMIN, UserRole.CLINIC_ADMIN, UserRole.FINANCE_OFFICER];

/**
 * Migration Center read paths (preview/dry-run) stay available while the flag is OFF.
 * Commit requires clinic.ops_depth_v4 ON (launch-locked).
 */
@Injectable()
export class OpsDepthMigrationService {
  constructor(private readonly flags: FeatureFlagsService) {}

  private tenantId(user: JwtUser): string {
    if (!user.tenantId) throw new ForbiddenException("Tenant required");
    return user.tenantId;
  }

  private assertImportRole(user: JwtUser) {
    if (!effectiveRoles(user).some((r) => IMPORT_ROLES.includes(r as UserRole))) {
      throw new ForbiddenException("Import role required");
    }
  }

  /** Opening-balance style CSV: sourceId,name,amountMinor — V6-001…004 integrity. */
  previewOpeningBalances(user: JwtUser, csvText: string, existingSourceIds: string[] = []): ImportReport {
    this.assertImportRole(user);
    this.tenantId(user);
    return preview(parseCsv(csvText), new Set(existingSourceIds));
  }

  /** Patient migration preview (phone/name fingerprints). Never mutates. */
  previewPatients(user: JwtUser, csvText: string): ImportPlan {
    this.assertImportRole(user);
    return previewImport(this.tenantId(user), csvText);
  }

  dryRunPatients(user: JwtUser, csvText: string, committedFingerprints: string[]): ImportPlan {
    this.assertImportRole(user);
    const tenantId = this.tenantId(user);
    const state: TenantImportState = { tenantId, committed: new Set(committedFingerprints) };
    return dryRunImport(tenantId, csvText, state);
  }

  async commitPatients(
    user: JwtUser,
    csvText: string,
    committedFingerprints: string[],
  ): Promise<{ plan: ImportPlan; nextFingerprints: string[] }> {
    this.assertImportRole(user);
    const tenantId = this.tenantId(user);
    const enabled = await this.flags.isEnabled(tenantId, OPS_DEPTH_FLAG);
    const state: TenantImportState = { tenantId, committed: new Set(committedFingerprints) };
    try {
      const { plan, next } = commitImport(tenantId, csvText, state, enabled);
      return { plan, nextFingerprints: [...next.committed] };
    } catch (e) {
      const err = e as Error & { code?: string; key?: string };
      if (err.code === "FEATURE_DISABLED") {
        throw new ForbiddenException({ code: "FEATURE_DISABLED", flag: err.key ?? V5_MIGRATION_RECOVERY_FLAG });
      }
      throw e;
    }
  }
}
