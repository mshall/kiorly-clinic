import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsArray, IsString } from "class-validator";
import { Lenient } from "../common/lenient-dto";

/** Body of `setSchedule` (was an inline type, which class-validator cannot check). Unknown fields are ignored, as before. */
@Lenient()
export class SplitPaymentsSetScheduleBodyDto {
  @ApiProperty({ type: [Object] })
  @IsArray()
  rows!: { dueOn: string; amount: number }[];
}

/** FIN-05: body of `PUT /billing/overpayment-policy`. The value is checked against REJECT | CREDIT_ON_ACCOUNT | REFUND_PENDING by the service (explicit POLICY_INVALID). */
@Lenient()
export class SetOverpaymentPolicyBodyDto {
  @ApiProperty()
  @IsString()
  clinicId!: string;

  @ApiProperty({ enum: ["REJECT", "CREDIT_ON_ACCOUNT", "REFUND_PENDING"] })
  @IsString()
  policy!: string;
}

/** FIN-05: body of `POST /billing/overpayments/:id/resolve`. The value is checked by the service (explicit ACTION_INVALID). */
@Lenient()
export class ResolveOverpaymentBodyDto {
  @ApiProperty({ enum: ["APPLY", "REFUND"] })
  @IsString()
  action!: "APPLY" | "REFUND";
}
