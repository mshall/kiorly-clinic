import { CallHandler, ExecutionContext, Inject, Injectable, NestInterceptor } from "@nestjs/common";
import type { Observable } from "rxjs";
import { PrismaService } from "../prisma/prisma.service";
import { checkPrivilegedMfa, type PrivilegedMfaRequest } from "./privileged-mfa.guard";

/**
 * SC-04 global privileged-MFA enforcement.
 *
 * Must be an interceptor (not APP_GUARD): global guards run BEFORE route-level JwtAuthGuard, so
 * `req.user` is undefined there and the check would always pass. Global interceptors run after
 * every guard (global, controller and route), so authentication has populated `req.user` by the
 * time this executes.
 */
@Injectable()
export class PrivilegedMfaInterceptor implements NestInterceptor {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async intercept(context: ExecutionContext, next: CallHandler): Promise<Observable<unknown>> {
    if (context.getType() !== "http") return next.handle();
    const req = context.switchToHttp().getRequest<PrivilegedMfaRequest>();
    await checkPrivilegedMfa(req, this.prisma);
    return next.handle();
  }
}
