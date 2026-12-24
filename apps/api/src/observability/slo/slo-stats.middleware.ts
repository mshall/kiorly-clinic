import type { NextFunction, Request, Response } from "express";
import { apiStats } from "./api-stats";
import { sloStatsEnabled } from "./slo.service";

/** Records status and latency per route class when the response finishes. Installed by main.ts unless SLO_STATS_ENABLED=false (default ON). Never reads bodies, headers or user data. */
export function sloStatsMiddleware(req: Request, res: Response, next: NextFunction): void {
  const start = process.hrtime.bigint();
  res.on("finish", () => {
    try {
      apiStats.record(req.method, req.originalUrl || req.url, res.statusCode, Number(process.hrtime.bigint() - start) / 1e6);
    } catch { /* statistics must never affect a request */ }
  });
  next();
}
export { sloStatsEnabled };
