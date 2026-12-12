import { providers } from "@kiorly/engines";

/**
 * Push delivery: the FCM / Expo / APNs sender is the shared `@kiorly/engines` provider-push-sender (no local copy, ADR-100). This file only adds what is
 * Clinic-specific: the default `fetch`, and the extra push-data keys the Clinic's own notifications already send.
 *
 * Behaviour note (the shared sender is stricter than the earlier local copy): data is an allow-list of ids and deep links whose values must be short
 * strings of safe characters; any other key, and any non-string or free-text value, is dropped, never sent. The Clinic's keys are listed below.
 */
export type PushMessage = providers.pushSender.PushMessage;
export type PushOutcome = providers.pushSender.PushOutcome;
export type PushConfig = providers.pushSender.PushConfig;
export type FetchFn = providers.pushSender.FetchFn;
export type ServiceAccount = providers.pushSender.ServiceAccount;

export const { isExpoToken, parseServiceAccount, pushProblems, pushConfigFromEnv } = providers.pushSender;

/** Data keys the Clinic's mobile notifications send on top of the shared allow-list (orderId, appointmentId, kind, templateId are already shared). */
export const CLINIC_PUSH_DATA_KEYS = ["alertKey", "alertId", "vitalsId", "requestId", "featureKey", "role", "pushId", "reportId", "level", "relatedType", "relatedId"] as const;

export class PushSender extends providers.pushSender.PushSender {
  constructor(cfg: PushConfig, fetchImpl: FetchFn = fetch, now?: () => number) {
    super({ extraDataKeys: CLINIC_PUSH_DATA_KEYS, ...cfg }, fetchImpl, now);
  }
}
