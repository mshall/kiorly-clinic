import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { AppointmentQueueStage, AppointmentStatus, BookingSource, VisitCollectionMode } from "@prisma/client";
import type { NoShowRiskView } from "../../common/no-show-risk";

export class AppointmentDto {
  @ApiPropertyOptional({ enum: ["IN_CLINIC", "HOME", "VIDEO"] })
  serviceLocation?: "IN_CLINIC" | "HOME" | "VIDEO";

  @ApiPropertyOptional({ enum: ["IN_PERSON", "HOME", "TELEHEALTH"], description: "Derived from serviceLocation (ADR-039)" })
  visitType?: "IN_PERSON" | "HOME" | "TELEHEALTH";

  @ApiPropertyOptional({ nullable: true, description: "ADR-039 telehealth session summary; joinUrl only for clinic staff who may share it" })
  telehealth?: { sessionId: string; status: string; mode: string; linkVersion: number; joinUrl?: string; opensAt: string; closesAt: string; needsStaffReview: boolean } | null;

  @ApiProperty()
  id!: string;

  @ApiProperty()
  clinicId!: string;

  @ApiPropertyOptional({ nullable: true, description: "Clinic display name (English)" })
  clinicNameEn!: string | null;

  @ApiPropertyOptional({ nullable: true, description: "Clinic display name (Arabic)" })
  clinicNameAr!: string | null;

  @ApiProperty()
  patientId!: string;

  @ApiPropertyOptional({
    description: "False when the linked patient is a provisional first-visit chart; complete registration before check-in/encounter/complete",
  })
  patientProfileComplete?: boolean;

  @ApiProperty()
  clinicianId!: string;

  @ApiPropertyOptional({
    nullable: true,
    description: "Clinician name: linked employee first/last (EN) when present, else user displayName",
  })
  clinicianName!: string | null;

  @ApiPropertyOptional({ nullable: true })
  clinicianFirstNameEn!: string | null;

  @ApiPropertyOptional({ nullable: true })
  clinicianLastNameEn!: string | null;

  @ApiPropertyOptional({ nullable: true })
  clinicianFirstNameAr!: string | null;

  @ApiPropertyOptional({ nullable: true })
  clinicianLastNameAr!: string | null;

  @ApiProperty()
  startsAt!: string;

  @ApiPropertyOptional({ nullable: true })
  endsAt!: string | null;

  @ApiProperty({ description: "Scheduled visit fee for this appointment" })
  feeAmount!: number;

  @ApiPropertyOptional({ description: "Whether scheduled fee and balances are visible for this viewer" })
  financialsVisible?: boolean;

  @ApiPropertyOptional({ enum: VisitCollectionMode, nullable: true })
  scheduledCollectionMode?: VisitCollectionMode | null;

  @ApiPropertyOptional({ nullable: true, description: "Planned transfer channel when scheduled fee uses money transfer" })
  scheduledTransferChannel?: string | null;

  @ApiProperty({ enum: AppointmentStatus })
  status!: AppointmentStatus;

  @ApiPropertyOptional({ nullable: true })
  notes!: string | null;

  @ApiPropertyOptional({ nullable: true, description: "Present on list responses when patient is included" })
  patientMrn?: string | null;

  @ApiPropertyOptional({ nullable: true })
  patientName?: string | null;

  @ApiPropertyOptional({ nullable: true })
  roomLabel?: string | null;

  @ApiPropertyOptional({ enum: AppointmentQueueStage, nullable: true })
  queueStage?: AppointmentQueueStage | null;

  @ApiPropertyOptional({ nullable: true, description: "Hint for auto room assignment when the encounter starts" })
  preferredRoomLabel?: string | null;

  @ApiPropertyOptional({ nullable: true })
  roomAssignedAt?: string | null;

  @ApiPropertyOptional({ nullable: true })
  checkedInAt?: string | null;

  @ApiPropertyOptional({ nullable: true })
  queueTicketNumber?: number | null;

  @ApiPropertyOptional({
    nullable: true,
    description: "Open draft or amended encounter created at check-in (when status is CHECKED_IN)",
  })
  openEncounterId?: string | null;

  @ApiPropertyOptional({ nullable: true, description: "Uncollected visit fee while encounter is open" })
  visitBalanceDueAmount?: number | null;

  @ApiPropertyOptional({ nullable: true })
  visitBalanceDueCurrency?: string | null;

  @ApiPropertyOptional({ nullable: true })
  visitBalanceRevenueId?: string | null;

  @ApiPropertyOptional({
    nullable: true,
    description: "Set when the patient confirmed via WhatsApp quick reply (MS-02)",
  })
  whatsappConfirmedAt?: string | null;

  @ApiProperty({ enum: BookingSource })
  bookingSource!: BookingSource;

  @ApiPropertyOptional({ nullable: true, description: "Another patient who booked on this patient's behalf (guardian, caregiver ...); the patient stays patientId" })
  bookedByPatientId?: string | null;

  @ApiPropertyOptional({ nullable: true, description: "Relationship under which bookedByPatientId booked (PARENT, LEGAL_GUARDIAN, CAREGIVER ...)" })
  bookedByRelation?: string | null;

  @ApiPropertyOptional({ nullable: true })
  attributionJson?: Record<string, unknown> | null;

  @ApiPropertyOptional({ nullable: true, description: "Frozen at booking time for commission attribution" })
  isNewPatientAtBooking?: boolean | null;

  @ApiPropertyOptional({ nullable: true })
  newPatientCheckedAt?: string | null;

  @ApiPropertyOptional({ description: "Whether this booking may incur Kiorly marketplace commission (CR-02)" })
  commissionChargeableAtBooking?: boolean;
  @ApiPropertyOptional({ nullable: true, enum: ["PROVIDER_LED", "MARKETPLACE", "UNATTRIBUTED"], description: "GRW-P1-D2: Kiorly attribution origin frozen at booking" })
  /** GRW-P1-D2: Kiorly attribution origin frozen at booking (PROVIDER_LED never carries a fee). Null = legacy / not from Kiorly. */
  acquisitionOrigin?: "PROVIDER_LED" | "MARKETPLACE" | "UNATTRIBUTED" | null;

  @ApiPropertyOptional({
    nullable: true,
    description:
      "FS-05 no-show risk (Pro+, upcoming SCHEDULED/CONFIRMED only): rule-based score, band, factors and a suggestion. method stays RULE_BASED until a trained model ships.",
  })
  noShowRisk?: NoShowRiskView | null;

  @ApiPropertyOptional({
    nullable: true,
    description:
      "KX-07 / FS-04 deposit on this booking: status PENDING | HELD | APPLIED | RELEASED | FORFEITED, source CLINIC | KIORLY_PAY | PAYMENT_LINK. Amount is 0 when money is hidden from the viewer.",
  })
  deposit?: AppointmentDepositView | null;

  @ApiPropertyOptional({ nullable: true, description: "PATIENT | CLINIC | SYSTEM (KX-06)" })
  cancelledBy?: string | null;

  @ApiPropertyOptional({ nullable: true })
  cancellationReason?: string | null;
}

export type AppointmentDepositView = {
  status: string;
  source: string;
  amount: number;
  currency: string;
  linkExpiresAt: string | null;
};
