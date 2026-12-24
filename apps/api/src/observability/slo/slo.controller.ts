import { Controller, ForbiddenException, Get, Header, NotFoundException, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { CurrentUser } from "../../auth/current-user.decorator";
import { JwtAuthGuard } from "../../auth/jwt-auth.guard";
import type { JwtUser } from "../../auth/jwt-user";
import { isPlatformSuperAdmin } from "../../common/platform-super-admin";
import { SloService, sloStatsEnabled } from "./slo.service";

/** E50: SLO and burn-rate view of THIS process. Platform operators only (it aggregates all organisations' traffic); 404 only when SLO_STATS_ENABLED=false (default ON). */
@ApiTags("platform")
@ApiBearerAuth("bearer")
@Controller("platform/observability/slo")
@UseGuards(JwtAuthGuard)
export class SloController {
  constructor(private readonly slo: SloService) {}

  private gate(user: JwtUser) {
    if (!isPlatformSuperAdmin(user)) throw new ForbiddenException("Platform operators only");
    if (!sloStatsEnabled()) throw new NotFoundException();
  }

  @Get()
  @ApiOperation({ summary: "E50: per-route-class availability and latency objectives with multi-window burn-rate alerts (process-local, last hour)" })
  report(@CurrentUser() user: JwtUser) {
    this.gate(user);
    return this.slo.report();
  }

  @Get("metrics")
  @Header("Content-Type", "text/plain; version=0.0.4")
  @ApiOperation({ summary: "E50: the same objectives as Prometheus text" })
  metrics(@CurrentUser() user: JwtUser) {
    this.gate(user);
    const r = this.slo.report();
    const lines = ["# HELP kiorly_slo_burn_rate Error-budget burn rate over the window (1 = sustainable)", "# TYPE kiorly_slo_burn_rate gauge"];
    for (const o of r.objectives) for (const w of ["m5", "m30", "h1"] as const) lines.push(`kiorly_slo_burn_rate{objective="${o.objective}",window="${w}"} ${Number.isFinite(o.burn[w]) ? o.burn[w] : 1e9}`);
    lines.push("# HELP kiorly_slo_alert 0 none, 1 ticket, 2 page", "# TYPE kiorly_slo_alert gauge");
    for (const o of r.objectives) lines.push(`kiorly_slo_alert{objective="${o.objective}"} ${o.severity === "PAGE" ? 2 : o.severity === "TICKET" ? 1 : 0}`);
    return lines.join("\n") + "\n";
  }
}
