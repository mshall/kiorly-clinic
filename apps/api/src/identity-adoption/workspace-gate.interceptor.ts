import { CallHandler, ConflictException, ExecutionContext, Inject, Injectable, NestInterceptor } from "@nestjs/common";
import type { Observable } from "rxjs";
import type { JwtUser } from "../auth/jwt-user";
import { PrismaService } from "../prisma/prisma.service";
import { WORKSPACE_HEADER, workspaceGateOn, workspaceStale } from "./workspace-gate";

/** Runs after the auth guards. Off unless configured (workspace-gate.ts); a user with no linked Passport is not gated. */
@Injectable()
export class WorkspaceGateInterceptor implements NestInterceptor {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async intercept(context: ExecutionContext, next: CallHandler): Promise<Observable<unknown>> {
    if (context.getType() === "http" && workspaceGateOn()) {
      const req = context.switchToHttp().getRequest<{ user?: JwtUser; headers: Record<string, string | string[] | undefined> }>();
      const user = req.user;
      if (user?.tenantId) {
        const link = await this.prisma.kiorlyIdentityLink.findUnique({ where: { userId: user.userId }, select: { subject: true } });
        if (link && await workspaceStale({ sub: link.subject, localOrgId: user.tenantId, contextId: req.headers[WORKSPACE_HEADER] })) {
          throw new ConflictException({ message: "This workspace changed. Open it again from the workspace switcher.", errorCode: "WORKSPACE_STALE" });
        }
      }
    }
    return next.handle();
  }
}
