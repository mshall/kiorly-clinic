import { Injectable } from "@nestjs/common";
import type { KiorlyPaymentProviderKey, PaymentGateway } from "./payment-gateway.interface";
import { BankTransferGateway } from "./bank.gateway";
import { FawryGateway } from "./fawry.gateway";
import { InstaPayGateway } from "./instapay.gateway";
import { PaymobGateway } from "./paymob.gateway";
import { HttpPspGateway } from "./http-psp.gateway";
import { isMock } from "../../common/provider-mode";
import { enabledPsps, kiorlyPayEnv, legacyHttpPspSet, pspVendor } from "../../common/provider-env";
import { gatewayAsPayAdapter } from "./pay-contract-bridge";
import type { PayAdapter } from "@kiorly/pay-contract";
import { FawryVendorGateway, PaymobVendorGateway } from "./vendor-psp.gateways";
import { kiorlyPayGateway } from "./kiorly-pay.gateway";

@Injectable()
export class PaymentGatewayRegistry {
  private readonly map = new Map<KiorlyPaymentProviderKey, PaymentGateway>();

  constructor() {
    // PSP mode real: the card/link providers speak the neutral HTTP contract (PSP_* env). Manual flows stay manual.
    // PAYMENT_PROVIDER=vendor: the native Paymob / FawryPay clients (PAYMENT_ENABLED_PSPS limits which exist; a disabled one answers "not available").
    const card: PaymentGateway[] = isMock("psp")
      ? [new PaymobGateway(), new FawryGateway()]
      : pspVendor() === "vendor"
        ? enabledPsps().map((p) => (p === "paymob" ? new PaymobVendorGateway() : new FawryVendorGateway()))
        // WS5: a Kiorly Pay-only deployment has no legacy HTTP PSP; then "paymob" / "fawry" answer "not available" (new card payments go through Kiorly Pay with the flag on)
        : legacyHttpPspSet() || !kiorlyPayEnv().anySet ? [new HttpPspGateway("paymob"), new HttpPspGateway("fawry")] : [];
    // Kiorly Pay (WS5): always registered so existing kiorly_pay payments can be refunded and confirmed; NEW payments use it only when the flag is on
    for (const gateway of [...card, new InstaPayGateway(), new BankTransferGateway(), kiorlyPayGateway()]) {
      this.map.set(gateway.key, gateway);
    }
  }

  get(key: string): PaymentGateway | null {
    return this.map.get(key as KiorlyPaymentProviderKey) ?? null;
  }

  /** The same gateway as a shared Kiorly Pay adapter (@kiorly/pay-contract). */
  getPayAdapter(key: string): PayAdapter | null {
    const g = this.get(key);
    return g ? gatewayAsPayAdapter(g) : null;
  }

  listKeys(): KiorlyPaymentProviderKey[] {
    return [...this.map.keys()];
  }
}