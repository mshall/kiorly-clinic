import { createParamDecorator, ExecutionContext } from "@nestjs/common";
import type { PlatformIntegrationPrincipal } from "../marketplace/platform-integration-client.service";

export const DirectSiteClient = createParamDecorator((_: unknown, ctx: ExecutionContext): PlatformIntegrationPrincipal => {
  return ctx.switchToHttp().getRequest<{ directSiteClient?: PlatformIntegrationPrincipal }>().directSiteClient!;
});
