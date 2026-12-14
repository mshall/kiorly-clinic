import { KiorlyPayRefundsController } from "./kiorly-pay-refunds.controller";
import { KiorlyPayReEnrolmentService } from "./kiorly-pay-reenrolment.service";
import { KiorlyPayRefundsService } from "./kiorly-pay-refunds.service";
import { Module } from "@nestjs/common";
import { CreditsModule } from "../credits/credits.module";
import { GrowthModule } from "../growth/growth.module";
import { SubscriptionsModule } from "../subscriptions/subscriptions.module";
import { KiorlyBillingPaymentsController } from "./kiorly-billing-payments.controller";
import { KiorlyInvoicesController } from "./kiorly-invoices.controller";
import { KiorlyInvoicesService } from "./kiorly-invoices.service";
import { KiorlyPaymentMethodsService } from "./kiorly-payment-methods.service";
import { KiorlyPaymentScheduler } from "./kiorly-payment.scheduler";
import { KiorlyPaymentService } from "./kiorly-payment.service";
import { KiorlyPaymentsWebhookController } from "./kiorly-payments-webhook.controller";
import { PaymentGatewayRegistry } from "./payment-gateways/payment-gateway.registry";
import { KiorexProgressController } from "./kiorly-progress.controller";
import { MarketplaceProgressService } from "./kiorly-progress.service";
import { LiteFeesService } from "./lite-fees.service";
import { MonthlyStatementController } from "./monthly-statement.controller";
import { MonthlyStatementService } from "./monthly-statement.service";
import { PayBookingMatrixController } from "./pay-booking-matrix.controller";
import { SettlementController } from "./settlement.controller";
import { SettlementScheduler } from "./settlement.scheduler";
import { SettlementService } from "./settlement.service";

@Module({
  imports: [CreditsModule, SubscriptionsModule, GrowthModule],
  controllers: [
    KiorlyInvoicesController,
    KiorlyPayRefundsController,
    KiorlyBillingPaymentsController,
    KiorlyPaymentsWebhookController,
    SettlementController,
    KiorexProgressController,
    MonthlyStatementController,
    PayBookingMatrixController,
  ],
  providers: [
    PaymentGatewayRegistry,
    KiorlyPayRefundsService,
    KiorlyPayReEnrolmentService,
    KiorlyPaymentMethodsService,
    KiorlyPaymentService,
    KiorlyPaymentScheduler,
    KiorlyInvoicesService,
    SettlementService,
    SettlementScheduler,
    MarketplaceProgressService,
    LiteFeesService,
    MonthlyStatementService,
  ],
  exports: [KiorlyInvoicesService, KiorlyPaymentService, PaymentGatewayRegistry, SettlementService, MarketplaceProgressService],
})
export class BillingPlatformModule {}