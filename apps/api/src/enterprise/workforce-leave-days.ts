import { LeaveStatus } from "@prisma/client";
import type { PrismaService } from "../prisma/prisma.service";
import type { LeaveSpan } from "./workforce-availability.core";

/** Approved HR leave spans for workforce planning (Enterprise §13.2). Additive read; does not mutate assignments. */
export async function loadApprovedLeaveSpans(
  prisma: PrismaService,
  tenantId: string,
  staffIds: readonly string[],
  window: { from: Date; to: Date },
): Promise<LeaveSpan[]> {
  if (!staffIds.length) return [];
  const rows = await prisma.leaveRequest.findMany({
    where: {
      employee: { tenantId, userId: { in: [...staffIds] } },
      status: LeaveStatus.APPROVED,
      startDate: { lte: window.to },
      endDate: { gte: window.from },
    },
    select: {
      status: true,
      startDate: true,
      endDate: true,
      employee: { select: { userId: true } },
    },
  });
  return rows
    .filter((r) => r.employee.userId)
    .map((r) => ({
      staffId: r.employee.userId!,
      from: r.startDate.toISOString().slice(0, 10),
      to: r.endDate.toISOString().slice(0, 10),
      status: "APPROVED" as const,
    }));
}