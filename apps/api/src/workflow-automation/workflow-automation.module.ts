import { Module } from "@nestjs/common";
import { FeatureFlagsModule } from "../feature-flags/feature-flags.module";
import { WorkflowAutomationController } from "./workflow-automation.controller";
import { WorkflowAutomationService } from "./workflow-automation.service";

@Module({ imports: [FeatureFlagsModule], controllers: [WorkflowAutomationController], providers: [WorkflowAutomationService], exports: [WorkflowAutomationService] })
export class WorkflowAutomationModule {}
