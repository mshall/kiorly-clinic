/**
 * ADR-110 invitation permission rules (pure).
 * Permission, mint and send are separate. This module never sends a message.
 */
import { patientMarketplaceAcquisition as pma } from "@kiorly/engines";

export type InvitePermissionAction = "REQUEST" | "AUTHORIZE" | "DECLINE" | "CANCEL";

export type InviteRowState =
  | "PERMISSION_PENDING"
  | "AUTHORIZED"
  | "DECLINED"
  | "QUEUED"
  | "CANCELLED"
  | "EXPIRED";

/** Product may mint a claim only after AUTHORIZED. Send is a separate gate. */
export function nextInviteState(current: InviteRowState, action: InvitePermissionAction, now: Date, expiresAt: Date): InviteRowState {
  if (expiresAt.getTime() <= now.getTime() && current !== "DECLINED" && current !== "CANCELLED") return "EXPIRED";
  switch (action) {
    case "REQUEST":
      if (current === "DECLINED" || current === "CANCELLED" || current === "EXPIRED") return "PERMISSION_PENDING";
      return current === "AUTHORIZED" || current === "QUEUED" ? current : "PERMISSION_PENDING";
    case "AUTHORIZE":
      if (current !== "PERMISSION_PENDING" && current !== "AUTHORIZED") throw new Error("INVITE_NOT_PENDING");
      return "AUTHORIZED";
    case "DECLINE":
      if (current === "QUEUED") throw new Error("INVITE_ALREADY_QUEUED");
      return "DECLINED";
    case "CANCEL":
      return "CANCELLED";
    default:
      throw new Error("INVITE_BAD_ACTION");
  }
}

/** Send is never allowed from this scaffold. Even AUTHORIZED invites stay unsent. */
export function assertSendBlocked(): never {
  // Keep in sync with assertLiveDispatchDisabled in acquisition-invite-messaging.ts.
  throw Object.assign(new Error("INVITE_SEND_DISABLED"), {
    code: "INVITE_SEND_DISABLED",
    message: "Marketplace invitation send stays disabled until counsel and ADR-110 enablement gates are recorded",
  });
}

export function canMintClaim(state: InviteRowState): boolean {
  return state === "AUTHORIZED" || state === "QUEUED";
}

export function workflowEventForAction(action: InvitePermissionAction): pma.AcquisitionWorkflowEvent {
  switch (action) {
    case "REQUEST":
      return "REQUEST_INVITATION_PERMISSION";
    case "AUTHORIZE":
      return "AUTHORIZE_INVITATION";
    case "DECLINE":
      return "DECLINE_INVITATION";
    case "CANCEL":
      return "CANCEL";
  }
}
