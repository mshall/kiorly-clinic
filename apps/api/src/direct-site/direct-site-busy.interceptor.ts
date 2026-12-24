import { CallHandler, ExecutionContext, HttpStatus, Injectable, NestInterceptor, ServiceUnavailableException } from "@nestjs/common";
import { catchError, Observable, throwError } from "rxjs";
import { isDbPoolExhausted } from "../common/db-pool-exhausted.filter";
import { DIRECT_SITE_ERROR } from "./direct-site.constants";

/** A transient Clinic-side failure (database pool saturated, connection lost) is the documented 503 `CLINIC_SYSTEM_BUSY` with Retry-After; every other error passes through unchanged. */
export function isTransientClinicFailure(e: unknown): boolean {
  if (isDbPoolExhausted(e)) return true;
  const code = (e as { code?: unknown } | null)?.code;
  return typeof code === "string" && ["P1001", "P1002", "P1008", "P1017", "P2034"].includes(code);
}

@Injectable()
export class DirectSiteBusyInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    return next.handle().pipe(
      catchError((e) => {
        // A paused clinic is already the documented 503 body; only add the Retry-After header.
        if ((e as { getResponse?: () => { code?: string; retryAfterSeconds?: number } })?.getResponse?.()?.code === DIRECT_SITE_ERROR.CLINIC_PAUSED) {
          context.switchToHttp().getResponse<{ setHeader?: (n: string, v: string) => void }>().setHeader?.("Retry-After", String((e as { getResponse: () => { retryAfterSeconds?: number } }).getResponse().retryAfterSeconds ?? 60));
          return throwError(() => e);
        }
        if (!isTransientClinicFailure(e)) return throwError(() => e);
        context.switchToHttp().getResponse<{ setHeader?: (n: string, v: string) => void }>().setHeader?.("Retry-After", "2");
        return throwError(() => new ServiceUnavailableException({ statusCode: HttpStatus.SERVICE_UNAVAILABLE, code: DIRECT_SITE_ERROR.SYSTEM_BUSY, message: "The clinic system is briefly busy. Please retry.", retryAfterSeconds: 2 }));
      }),
    );
  }
}
