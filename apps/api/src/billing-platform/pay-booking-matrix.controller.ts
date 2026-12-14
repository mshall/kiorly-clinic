import { Body, Controller, ForbiddenException, Get, HttpCode, Post, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { UserRole } from "@prisma/client";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import type { JwtUser } from "../auth/jwt-user";
import { hasRole } from "../common/effective-roles";
import {
  PAY_BOOKING_SCENARIOS,
  applyBooking,
  applyPayAttempt,
  assertScenarioInvariants,
  compensateIfRequired,
  initialState,
  queryPayStatus,
  type PayBookingState,
  type PayOutcome,
} from "./pay-booking-matrix.core";

/**
 * Sandbox Pay×booking matrix — no PSP calls. GROUP_ADMIN / FINANCE only.
 */
@ApiTags("billing-platform")
@ApiBearerAuth("bearer")
@Controller("billing-platform/pay-booking-matrix")
@UseGuards(JwtAuthGuard)
export class PayBookingMatrixController {
  private assertFinance(user: JwtUser) {
    if (!hasRole(user, UserRole.GROUP_ADMIN) && !hasRole(user, UserRole.FINANCE_OFFICER)) {
      throw new ForbiddenException("Finance role required");
    }
  }

  @Get("scenarios")
  @ApiOperation({ summary: "List sandbox Pay×booking scenarios (no live PSP)" })
  scenarios(@CurrentUser() user: JwtUser) {
    this.assertFinance(user);
    return { scenarios: PAY_BOOKING_SCENARIOS, livePsp: false as const };
  }

  @Post("simulate")
  @HttpCode(200)
  @ApiOperation({ summary: "Simulate Pay×booking steps in memory; never opens a second gateway on ambiguity" })
  simulate(
    @CurrentUser() user: JwtUser,
    @Body()
    body: {
      scenarioId: string;
      intentId?: string;
      billedMinor?: number;
      steps?: Array<"APPLY_PAY" | "APPLY_BOOKING" | "QUERY_STATUS" | "COMPENSATE" | "RETRY_SECOND_GATEWAY">;
      ambiguousAs?: PayOutcome;
    },
  ) {
    this.assertFinance(user);
    const scenario = PAY_BOOKING_SCENARIOS.find((s) => s.id === body.scenarioId);
    if (!scenario) throw new ForbiddenException({ code: "UNKNOWN_SCENARIO" });
    const billed = body.billedMinor ?? 10_000;
    let state = initialState(body.intentId ?? `syn-${scenario.id}`, "sandbox-gw", billed);
    const log: Array<{ step: string; state: PayBookingState }> = [];
    const steps = body.steps ?? ["APPLY_PAY", "APPLY_BOOKING", "QUERY_STATUS", "COMPENSATE"];
    for (const step of steps) {
      if (step === "APPLY_PAY") {
        try {
          state = applyPayAttempt(state, scenario.pay === "NONE" ? "NONE" : scenario.pay, billed);
        } catch (e) {
          const err = e as Error & { code?: string };
          throw new ForbiddenException({ code: err.code ?? "PAY_ATTEMPT_REFUSED", message: err.message });
        }
      } else if (step === "APPLY_BOOKING") {
        state = applyBooking(state, scenario.booking);
      } else if (step === "QUERY_STATUS") {
        state = queryPayStatus(state, body.ambiguousAs ?? scenario.pay, billed);
      } else if (step === "COMPENSATE") {
        state = compensateIfRequired(state);
      } else if (step === "RETRY_SECOND_GATEWAY") {
        throw new ForbiddenException({ code: "SECOND_GATEWAY_FORBIDDEN" });
      }
      log.push({ step, state: { ...state } });
    }
    try {
      assertScenarioInvariants(scenario, state);
    } catch (e) {
      const err = e as Error & { code?: string };
      return { scenario, state, log, invariantsOk: false, code: err.code ?? "INVARIANT", livePsp: false as const };
    }
    return { scenario, state, log, invariantsOk: true, livePsp: false as const };
  }
}
