import { Controller, ForbiddenException, Get, HttpCode, Param, Post, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { UserRole } from "@prisma/client";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { CurrentUser } from "../auth/current-user.decorator";
import type { JwtUser } from "../auth/jwt-user";
import { FeatureGuard } from "../feature-flags/feature.guard";
import { RequiresFeature } from "../feature-flags/requires-feature.decorator";
import { hasRole } from "../common/effective-roles";
import { EnterpriseMpiService } from "./enterprise-mpi.service";
import { ENTERPRISE_MPI_FLAG } from "./enterprise-mpi.constants";

function assertMpiReader(user: JwtUser, tenantId: string) {
  if (!user.tenantId || user.tenantId !== tenantId) throw new ForbiddenException("Organization scope required");
  if (hasRole(user, UserRole.GROUP_ADMIN) || hasRole(user, UserRole.GROUP_SUPERVISOR)) return;
  throw new ForbiddenException("MPI review queue requires group admin or group supervisor");
}

function assertMpiWriter(user: JwtUser, tenantId: string) {
  if (!user.tenantId || user.tenantId !== tenantId) throw new ForbiddenException("Organization scope required");
  if (!hasRole(user, UserRole.GROUP_ADMIN)) throw new ForbiddenException("Controlled unmerge requires group administrator");
}

/** Enterprise MPI: reads are open to group admin/supervisor; controlled unmerge needs clinic.enterprise_mpi (OFF => 403 FEATURE_DISABLED). */
@ApiTags("enterprise-mpi")
@ApiBearerAuth("bearer")
@Controller("enterprise/mpi")
@UseGuards(JwtAuthGuard, FeatureGuard)
export class EnterpriseMpiController {
  constructor(private readonly mpi: EnterpriseMpiService) {}

  @Get("status")
  status(@CurrentUser() user: JwtUser) {
    return this.mpi.status(user);
  }

  @Get("review-queue")
  reviewQueue(@CurrentUser() user: JwtUser) {
    const tenantId = user.tenantId!;
    assertMpiReader(user, tenantId);
    return this.mpi.reviewQueue(tenantId);
  }

  @Get("patients/:patientId/resolve")
  resolve(@CurrentUser() user: JwtUser, @Param("patientId") patientId: string) {
    const tenantId = user.tenantId!;
    assertMpiReader(user, tenantId);
    return this.mpi.resolveHistoricalId(tenantId, patientId);
  }

  @Get("patients/:patientId/historical-ids")
  historicalIds(@CurrentUser() user: JwtUser, @Param("patientId") patientId: string) {
    const tenantId = user.tenantId!;
    assertMpiReader(user, tenantId);
    return this.mpi.listHistoricalIds(tenantId, patientId);
  }

  @Post("lineage/:lineageId/unmerge")
  @HttpCode(200)
  @RequiresFeature(ENTERPRISE_MPI_FLAG)
  unmerge(@CurrentUser() user: JwtUser, @Param("lineageId") lineageId: string) {
    const tenantId = user.tenantId!;
    assertMpiWriter(user, tenantId);
    return this.mpi.controlledUnmerge(tenantId, user, lineageId);
  }
}
