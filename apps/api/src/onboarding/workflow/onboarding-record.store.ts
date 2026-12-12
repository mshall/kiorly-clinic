import { providerOnboardingWorkflow as wf } from "@kiorly/engines";
import type { Prisma } from "@prisma/client";
import type { PrismaService } from "../../prisma/prisma.service";

/** Wave 3: the engine OnboardingStore on Postgres. A save succeeds only when the stored revision equals the expected one (insert when -1). */
export class PrismaOnboardingStore implements wf.OnboardingStore {
  constructor(private readonly prisma: PrismaService, private readonly tenantId: string) {}

  async load(applicationId: string): Promise<wf.OnboardingRecord | null> {
    const row = await this.prisma.providerOnboardingRecord.findUnique({ where: { applicationId } });
    return row ? (row.recordJson as unknown as wf.OnboardingRecord) : null;
  }

  async save(r: wf.OnboardingRecord, expectedRevision: number): Promise<boolean> {
    const json = r as unknown as Prisma.InputJsonValue;
    if (expectedRevision === -1) {
      try {
        await this.prisma.providerOnboardingRecord.create({ data: { tenantId: this.tenantId, applicationId: r.applicationId, status: r.status, revision: r.revision, recordJson: json } });
        return true;
      } catch (e) {
        if ((e as { code?: string }).code === "P2002") return false;
        throw e;
      }
    }
    const n = await this.prisma.providerOnboardingRecord.updateMany({ where: { applicationId: r.applicationId, revision: expectedRevision }, data: { status: r.status, revision: r.revision, recordJson: json } });
    return n.count === 1;
  }
}
