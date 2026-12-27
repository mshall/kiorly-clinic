#!/usr/bin/env node
// P12-01 current-ref call-site inventory driver. Reuses the committed scanner _docs/separation/tools/ah-c2-p12-01-w1-callsites.mjs
// as a read-only child process (never copies its parser), then assigns dispositions with group-key rules instead of bare line keys:
//   group = repo|file|direct|model|op|kind  or  repo|file|other|kind|detail, sites paired in ascending line order.
// Safety: a group with more than one distinct (coverage, target) rule value ALSO requires exact line equality, so a shifted
// multi-coverage group is refused (UNCATEGORISED) rather than mispaired. Unused rules are reported as staleRules and fail the run.
// Deterministic: JSON has pins and no wall-clock field, so two runs on the same inputs are byte-identical.
// Usage:
//   node p12-01-w1-callsites-current.mjs --marketplace <mp checkout> --platform <bc checkout> [--engine <scanner.mjs>] [--json out.json] [--md tables.md] [--quiet]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync, execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_ENGINE = path.resolve(HERE, '../../separation/tools/ah-c2-p12-01-w1-callsites.mjs');
export const COVERAGES = ['notify', 'g2', 'owner', 'gap', 'UNCATEGORISED'];

const DISPOSITION_RULES = {
  "mp|channels/channels.controller.ts|other|inbound|hub.receive": [[44, "gap", "inbound-receive (hub.receive writes MessageLog)"]],
  "mp|channels/whatsapp-booking.service.ts|direct|NotificationPreference|upsert|write": [[88, "g2", "setPreference (source STOP_KEYWORD, enabled false)"]],
  "mp|channels/whatsapp-booking.service.ts|other|inbound|hub.onInbound": [[46, "gap", "inbound-receive (hub.onInbound)"]],
  "mp|channels/whatsapp-booking.service.ts|other|lib-call|suppression.add": [[86, "gap", "suppression-write"]],
  "mp|channels/whatsapp-booking.service.ts|other|send|hub.send": [[49, "gap", "send-whatsapp-conversational"]],
  "mp|continuity/handoff.service.ts|direct|Message|findMany|read": [[49, "g2", "messageStatus (dedupeKeyPrefix)"], [195, "g2", "messageStatus (dedupeKeyPrefix)"]],
  "mp|continuity/handoff.service.ts|direct|Message|updateMany|write": [[198, "g2", "requeueFailed (LAB_RESULT_RELEASED prefix)"]],
  "mp|continuity/handoff.service.ts|other|lib-call|engagement.deliver": [[199, "g2", "requeueFailed (delivery happens in the owner)"]],
  "mp|continuity/recall.service.ts|other|send|engagement.notify": [[143, "notify", "notify.send"]],
  "mp|growth/lifecycle/lifecycle-admin.controller.ts|direct|CommunicationSuppression|findMany|read": [[76, "gap", "suppression-admin-read"]],
  "mp|growth/lifecycle/lifecycle-admin.controller.ts|direct|CommunicationSuppression|findUnique|read": [[89, "gap", "suppression-admin-read"]],
  "mp|growth/lifecycle/lifecycle-admin.controller.ts|direct|CommunicationSuppression|updateMany|write": [[100, "gap", "suppression-admin-write"]],
  "mp|growth/lifecycle/lifecycle-admin.controller.ts|other|lib-call|suppression.add": [[82, "gap", "suppression-admin-write"]],
  "mp|growth/lifecycle/lifecycle-admin.controller.ts|other|send|engagement.notify": [[113, "notify", "notify.send"]],
  "mp|growth/lifecycle/lifecycle-state.service.ts|direct|DeviceToken|findFirst|read": [[27, "gap", "device-registry-read"]],
  "mp|growth/lifecycle/send-gate.service.ts|direct|Message|findUnique|read": [[63, "g2", "messageStatus"], [109, "g2", "messageStatus"]],
  "mp|growth/lifecycle/send-gate.service.ts|direct|NotificationPreference|findUnique|read": [[50, "g2", "getPreferences"]],
  "mp|growth/lifecycle/send-gate.service.ts|other|lib-call|engagement.activeDevices": [[51, "gap", "device-registry-read"]],
  "mp|growth/lifecycle/send-gate.service.ts|other|lib-call|engagement.marketingSentSince": [[55, "g2", "marketingSentSince"]],
  "mp|growth/lifecycle/send-gate.service.ts|other|lib-call|suppression.isSuppressed": [[54, "gap", "suppression-read"]],
  "mp|growth/lifecycle/send-gate.service.ts|other|send|engagement.notify": [[93, "notify", "notify.send"]],
  "mp|partner-leads/lead-alerts.service.ts|direct|DeviceToken|findMany|read": [[161, "gap", "device-registry-read"]],
  "mp|partner-leads/lead-alerts.service.ts|other|send|notifier.service.dispatch": [[143, "gap", "send-lead-alert (notify.send candidate: OPS_LEAD_ALERT template exists; staff preference store differs)"]],
  "mp|passport-v3-g4/link-intent.service.ts|direct|DeviceToken|findFirst|read": [[86, "gap", "device-registry-read"]],
  "mp|passport-v3-g4/link-notification.service.ts|direct|DeviceToken|findMany|read": [[59, "gap", "device-registry-read"]],
  "mp|passport-v3-g4/link-notification.service.ts|direct|NotificationPreference|findUnique|read": [[33, "g2", "getPreferences"]],
  "mp|passport-v3-g4/link-notification.service.ts|other|send|hub.send": [[61, "gap", "send-push-lock-screen (not a TEMPLATES kind, raw PUSH payload)"]],
  "mp|patient-trust/patient-notice.service.ts|direct|Message|count|read": [[73, "g2", "countRecent"], [74, "g2", "countRecent"], [75, "g2", "countRecent"]],
  "mp|patient-trust/patient-notice.service.ts|direct|Message|findUnique|read": [[88, "g2", "messageStatus"], [122, "g2", "messageStatus"]],
  "mp|patient-trust/patient-notice.service.ts|direct|Message|updateMany|write": [[130, "g2", "markRead"]],
  "mp|patient-trust/patient-notice.service.ts|other|lib-call|engagement.listDevices": [[97, "gap", "device-registry-read"]],
  "mp|patient-trust/patient-notice.service.ts|other|lib-call|engagement.registerDeliveryGuard": [[35, "gap", "delivery-guard (callback registered into the owner pipeline)"]],
  "mp|patient-trust/patient-notice.service.ts|other|send|engagement.notify": [[103, "notify", "notify.send"]],
  "pl|channel-config/dead-letter.service.ts|direct|ChannelDeadLetter|findMany|read": [[40, "owner", "owner retry ledger / admin dead-letters (module STAY-DI: owner-only gap)"], [53, "owner", "owner retry ledger / admin dead-letters (module STAY-DI: owner-only gap)"]],
  "pl|channel-config/dead-letter.service.ts|direct|ChannelDeadLetter|findUnique|read": [[27, "owner", "owner retry ledger / admin dead-letters (module STAY-DI: owner-only gap)"], [58, "owner", "owner retry ledger / admin dead-letters (module STAY-DI: owner-only gap)"]],
  "pl|channel-config/dead-letter.service.ts|direct|ChannelDeadLetter|groupBy|read": [[54, "owner", "owner retry ledger / admin dead-letters (module STAY-DI: owner-only gap)"]],
  "pl|channel-config/dead-letter.service.ts|direct|ChannelDeadLetter|updateMany|write": [[51, "owner", "owner retry ledger / admin dead-letters (module STAY-DI: owner-only gap)"]],
  "pl|channel-config/dead-letter.service.ts|direct|ChannelDeadLetter|update|write": [[44, "owner", "owner retry ledger / admin dead-letters (module STAY-DI: owner-only gap)"], [60, "owner", "owner retry ledger / admin dead-letters (module STAY-DI: owner-only gap)"], [62, "owner", "owner retry ledger / admin dead-letters (module STAY-DI: owner-only gap)"]],
  "pl|channel-config/dead-letter.service.ts|direct|ChannelDeadLetter|upsert|write": [[33, "owner", "owner retry ledger / admin dead-letters (module STAY-DI: owner-only gap)"]],
  "pl|channel-config/dead-letter.service.ts|direct|Message|updateMany|write": [[43, "owner", "owner retry ledger / admin dead-letters (module STAY-DI: owner-only gap)"], [59, "owner", "owner retry ledger / admin dead-letters (module STAY-DI: owner-only gap)"]],
  "pl|comms/comms-admin.service.ts|direct|CommsProductConfig|findMany|read": [[163, "owner", "owner admin (S5-CAND)"]],
  "pl|comms/comms-admin.service.ts|direct|CommsProductConfig|upsert|write": [[156, "owner", "owner admin (S5-CAND)"]],
  "pl|comms/comms-admin.service.ts|direct|CommsSenderProfile|create|write": [[111, "owner", "owner admin (S5-CAND)"]],
  "pl|comms/comms-admin.service.ts|direct|CommsSenderProfile|findFirst|read": [[132, "owner", "owner admin (S5-CAND)"]],
  "pl|comms/comms-admin.service.ts|direct|CommsSenderProfile|findMany|read": [[133, "owner", "owner admin (S5-CAND)"]],
  "pl|comms/comms-admin.service.ts|direct|CommsSenderProfile|findUnique|read": [[117, "owner", "owner admin (S5-CAND)"]],
  "pl|comms/comms-admin.service.ts|direct|CommsSenderProfile|updateMany|write": [[125, "owner", "owner admin (S5-CAND)"]],
  "pl|comms/comms-admin.service.ts|direct|CommsSenderProfile|update|write": [[123, "owner", "owner admin (S5-CAND)"], [126, "owner", "owner admin (S5-CAND)"]],
  "pl|comms/comms-admin.service.ts|direct|CommsTemplate|create|write": [[70, "owner", "owner admin (S5-CAND)"]],
  "pl|comms/comms-admin.service.ts|direct|CommsTemplate|findFirst|read": [[37, "owner", "owner admin (S5-CAND)"], [67, "owner", "owner admin (S5-CAND)"]],
  "pl|comms/comms-admin.service.ts|direct|CommsTemplate|findMany|read": [[97, "owner", "owner admin (S5-CAND)"]],
  "pl|comms/comms-admin.service.ts|direct|CommsTemplate|findUnique|read": [[76, "owner", "owner admin (S5-CAND)"]],
  "pl|comms/comms-admin.service.ts|direct|CommsTemplate|updateMany|write": [[89, "owner", "owner admin (S5-CAND)"]],
  "pl|comms/comms-admin.service.ts|direct|CommsTemplate|update|write": [[84, "owner", "owner admin (S5-CAND)"], [90, "owner", "owner admin (S5-CAND)"]],
  "pl|comms/comms-admin.service.ts|direct|Communication|findMany|read": [[169, "owner", "owner admin (S5-CAND)"]],
  "pl|comms/comms-admin.service.ts|direct|Communication|groupBy|read": [[175, "owner", "owner admin (S5-CAND)"]],
  "pl|comms/comms.guard.ts|direct|CommsNonce|create|write": [[35, "owner", "owner ingress guard (S5-CAND)"]],
  "pl|comms/comms.guard.ts|direct|CommsProductConfig|findUnique|read": [[37, "owner", "owner ingress guard (S5-CAND)"]],
  "pl|comms/comms.service.ts|direct|CommsNonce|deleteMany|write": [[123, "owner", "owner pipeline (S5-CAND)"]],
  "pl|comms/comms.service.ts|direct|CommsProductConfig|findUnique|read": [[142, "owner", "owner pipeline (S5-CAND)"], [364, "owner", "owner pipeline (S5-CAND)"], [415, "owner", "owner pipeline (S5-CAND)"], [450, "owner", "owner pipeline (S5-CAND)"], [510, "owner", "owner pipeline (S5-CAND)"]],
  "pl|comms/comms.service.ts|direct|CommunicationAttempt|create|write": [[257, "owner", "owner pipeline (S5-CAND)"], [268, "owner", "owner pipeline (S5-CAND)"]],
  "pl|comms/comms.service.ts|direct|CommunicationAttempt|findFirst|read": [[332, "owner", "owner pipeline (S5-CAND)"]],
  "pl|comms/comms.service.ts|direct|CommunicationAttempt|findMany|read": [[534, "owner", "owner pipeline (S5-CAND)"]],
  "pl|comms/comms.service.ts|direct|CommunicationAttempt|updateMany|write": [[348, "owner", "owner pipeline (S5-CAND)"], [352, "owner", "owner pipeline (S5-CAND)"]],
  "pl|comms/comms.service.ts|direct|CommunicationDedupe|findUnique|read": [[174, "owner", "owner pipeline (S5-CAND)"]],
  "pl|comms/comms.service.ts|direct|CommunicationDedupe|upsert|write": [[176, "owner", "owner pipeline (S5-CAND)"]],
  "pl|comms/comms.service.ts|direct|CommunicationSuppression|findMany|read": [[206, "owner", "owner pipeline (S5-CAND)"]],
  "pl|comms/comms.service.ts|direct|CommunicationSuppression|updateMany|write": [[518, "owner", "owner pipeline (S5-CAND)"]],
  "pl|comms/comms.service.ts|direct|Communication|create|write": [[188, "owner", "owner pipeline (S5-CAND)"], [219, "owner", "owner pipeline (S5-CAND)"], [432, "owner", "owner pipeline (S5-CAND)"]],
  "pl|comms/comms.service.ts|direct|Communication|findFirst|read": [[448, "owner", "owner pipeline (S5-CAND)"]],
  "pl|comms/comms.service.ts|direct|Communication|findMany|read": [[119, "owner", "owner pipeline (S5-CAND)"], [284, "owner", "owner pipeline (S5-CAND)"], [326, "owner", "owner pipeline (S5-CAND)"], [473, "owner", "owner pipeline (S5-CAND)"]],
  "pl|comms/comms.service.ts|direct|Communication|findUniqueOrThrow|read": [[230, "owner", "owner pipeline (S5-CAND)"]],
  "pl|comms/comms.service.ts|direct|Communication|findUnique|read": [[165, "owner", "owner pipeline (S5-CAND)"], [341, "owner", "owner pipeline (S5-CAND)"], [487, "owner", "owner pipeline (S5-CAND)"], [496, "owner", "owner pipeline (S5-CAND)"]],
  "pl|comms/comms.service.ts|direct|Communication|updateMany|write": [[124, "owner", "owner pipeline (S5-CAND)"], [126, "owner", "owner pipeline (S5-CAND)"], [228, "owner", "owner pipeline (S5-CAND)"], [292, "owner", "owner pipeline (S5-CAND)"], [357, "owner", "owner pipeline (S5-CAND)"], [502, "owner", "owner pipeline (S5-CAND)"]],
  "pl|comms/comms.service.ts|direct|Communication|update|write": [[232, "owner", "owner pipeline (S5-CAND)"], [247, "owner", "owner pipeline (S5-CAND)"], [259, "owner", "owner pipeline (S5-CAND)"], [270, "owner", "owner pipeline (S5-CAND)"], [275, "owner", "owner pipeline (S5-CAND)"], [303, "owner", "owner pipeline (S5-CAND)"]],
  "pl|comms/comms.service.ts|direct|MessageLog|findMany|read": [[319, "owner", "owner pipeline (S5-CAND)"], [345, "owner", "owner pipeline (S5-CAND)"]],
  "pl|comms/comms.service.ts|other|hub-state|hub.suppress": [[520, "owner", "owner opt-out suppression (S5-CAND)"]],
  "pl|comms/comms.service.ts|other|inbound|hub.onReply": [[73, "owner", "owner hub hook onReply"]],
  "pl|comms/comms.service.ts|other|inbound|hub.onStatusChanged": [[74, "owner", "owner hub hook onStatusChanged"]],
  "pl|comms/comms.service.ts|other|inbound|hub.onSuppressed": [[72, "owner", "owner hub hook onSuppressed"]],
  "pl|comms/comms.service.ts|other|send|hub.send": [[267, "owner", "owner send through hub (S5-CAND)"]],
  "pl|comms/web-push.sender.ts|direct|MessageLog|create|write": [[52, "owner", "owner Web Push sender (S5-CAND)"], [98, "owner", "owner Web Push sender (S5-CAND)"]],
  "pl|content-i18n/content-i18n.service.ts|direct|CommsTemplate|findFirst|read": [[74, "gap", "owner-read-comms-template (module STAY-DI)"]],
  "pl|engagement/dev-samples.controller.ts|other|send|hub.send": [[40, "owner", "owner dev sample send"]],
  "pl|engagement/engagement.service.ts|direct|DeviceToken|findMany|read": [[280, "gap", "device-registry-read"], [292, "gap", "device-registry-read"]],
  "pl|engagement/engagement.service.ts|direct|DeviceToken|updateMany|write": [[293, "gap", "device-registry-write"], [298, "gap", "device-registry-write"]],
  "pl|engagement/engagement.service.ts|direct|DeviceToken|upsert|write": [[286, "gap", "device-registry-write"]],
  "pl|engagement/engagement.service.ts|direct|Message|create|write": [[138, "owner", "owner pipeline (notify queue)"]],
  "pl|engagement/engagement.service.ts|direct|Message|findMany|read": [[103, "g2", "marketingSentSince"], [257, "owner", "owner pipeline (processDue)"], [305, "g2", "listInApp"], [330, "owner", "owner admin (ops messageLog)"]],
  "pl|engagement/engagement.service.ts|direct|Message|findUnique|read": [[136, "owner", "owner pipeline (notify queue)"], [153, "owner", "owner pipeline (deliver)"]],
  "pl|engagement/engagement.service.ts|direct|Message|updateMany|write": [[272, "gap", "cancelBookingMessages (library write called by records module)"], [318, "g2", "markRead"]],
  "pl|engagement/engagement.service.ts|direct|Message|update|write": [[157, "owner", "owner pipeline (deliver)"], [201, "owner", "owner pipeline (deliver)"], [205, "owner", "owner pipeline (deliver)"]],
  "pl|engagement/engagement.service.ts|direct|NotificationPreference|findMany|read": [[322, "g2", "getPreferences"]],
  "pl|engagement/engagement.service.ts|direct|NotificationPreference|findUnique|read": [[59, "owner", "owner pipeline preference callback"]],
  "pl|engagement/engagement.service.ts|direct|NotificationPreference|upsert|write": [[326, "g2", "setPreference"]],
  "pl|engagement/engagement.service.ts|other|lib-call|suppression.isHashSuppressed": [[62, "owner", "owner pipeline suppression read"]],
  "pl|engagement/engagement.service.ts|other|lib-call|suppression.isSuppressed": [[68, "owner", "owner pipeline suppression read"]],
  "pl|messaging/dev-messaging.controller.ts|direct|MessageLog|findUniqueOrThrow|read": [[76, "owner", "owner dev endpoint"]],
  "pl|messaging/dev-messaging.controller.ts|direct|MessageLog|findUnique|read": [[71, "owner", "owner dev endpoint"]],
  "pl|messaging/dev-messaging.controller.ts|other|hub-state|hub.clear": [[65, "owner", "owner dev clear"]],
  "pl|messaging/dev-messaging.controller.ts|other|hub-state|hub.list": [[45, "owner", "owner dev view"], [54, "owner", "owner dev view"]],
  "pl|messaging/dev-messaging.controller.ts|other|hub-state|hub.simulateDeliveries": [[60, "owner", "owner dev tick"]],
  "pl|messaging/dev-messaging.controller.ts|other|inbound|hub.handleStatusWebhook": [[75, "owner", "owner dev webhook simulate"]],
  "pl|messaging/dev-messaging.controller.ts|other|inbound|hub.receive": [[44, "owner", "owner dev receive"]],
  "pl|messaging/messaging-ops.service.ts|direct|DeviceToken|findFirst|read": [[107, "owner", "owner admin test-send"]],
  "pl|messaging/messaging-ops.service.ts|other|hub-state|hub.getState": [[65, "owner", "owner admin state view"], [65, "owner", "owner admin state view"], [65, "owner", "owner admin state view"]],
  "pl|messaging/messaging-ops.service.ts|other|hub-state|hub.setState": [[147, "owner", "owner admin state write"]],
  "pl|messaging/messaging-ops.service.ts|other|send|hub.send": [[116, "owner", "owner admin test send"]],
  "pl|messaging/messaging-webhook.controller.ts|other|hub-state|hub.suppressHash": [[68, "owner", "owner one-click unsubscribe suppression"]],
  "pl|messaging/messaging-webhook.controller.ts|other|inbound|hub.handleStatusWebhook": [[40, "owner", "owner provider webhook"], [48, "owner", "owner provider webhook"]],
  "pl|messaging/messaging.hub.ts|direct|CommunicationSuppression|count|read": [[140, "owner", "owner pipeline single sender (module STAY-DI: owner-only gap)"]],
  "pl|messaging/messaging.hub.ts|direct|CommunicationSuppression|upsert|write": [[218, "owner", "owner pipeline single sender (module STAY-DI: owner-only gap)"]],
  "pl|messaging/messaging.hub.ts|direct|DeviceToken|updateMany|write": [[177, "owner", "owner pipeline single sender (module STAY-DI: owner-only gap)"], [294, "owner", "owner pipeline single sender (module STAY-DI: owner-only gap)"]],
  "pl|messaging/messaging.hub.ts|direct|MessageLog|create|write": [[168, "owner", "owner pipeline single sender (module STAY-DI: owner-only gap)"], [237, "owner", "owner pipeline single sender (module STAY-DI: owner-only gap)"]],
  "pl|messaging/messaging.hub.ts|direct|MessageLog|deleteMany|write": [[379, "owner", "owner pipeline single sender (module STAY-DI: owner-only gap)"]],
  "pl|messaging/messaging.hub.ts|direct|MessageLog|findFirst|read": [[232, "owner", "owner pipeline single sender (module STAY-DI: owner-only gap)"], [241, "owner", "owner pipeline single sender (module STAY-DI: owner-only gap)"], [332, "owner", "owner pipeline single sender (module STAY-DI: owner-only gap)"]],
  "pl|messaging/messaging.hub.ts|direct|MessageLog|findMany|read": [[368, "owner", "owner pipeline single sender (module STAY-DI: owner-only gap)"]],
  "pl|messaging/messaging.hub.ts|direct|MessageLog|findUnique|read": [[279, "owner", "owner pipeline single sender (module STAY-DI: owner-only gap)"]],
  "pl|messaging/messaging.hub.ts|direct|MessageLog|groupBy|read": [[374, "owner", "owner pipeline single sender (module STAY-DI: owner-only gap)"]],
  "pl|messaging/messaging.hub.ts|direct|MessageLog|updateMany|write": [[273, "owner", "owner pipeline single sender (module STAY-DI: owner-only gap)"]],
  "pl|messaging/messaging.hub.ts|direct|MessageLog|update|write": [[173, "owner", "owner pipeline single sender (module STAY-DI: owner-only gap)"], [179, "owner", "owner pipeline single sender (module STAY-DI: owner-only gap)"], [183, "owner", "owner pipeline single sender (module STAY-DI: owner-only gap)"], [187, "owner", "owner pipeline single sender (module STAY-DI: owner-only gap)"], [284, "owner", "owner pipeline single sender (module STAY-DI: owner-only gap)"], [337, "owner", "owner pipeline single sender (module STAY-DI: owner-only gap)"], [344, "owner", "owner pipeline single sender (module STAY-DI: owner-only gap)"]],
  "pl|messaging/messaging.hub.ts|direct|Message|updateMany|write": [[338, "owner", "owner pipeline single sender (module STAY-DI: owner-only gap)"]],
  "pl|messaging/messaging.hub.ts|direct|MessagingChannelState|deleteMany|write": [[121, "owner", "owner pipeline single sender (module STAY-DI: owner-only gap)"]],
  "pl|messaging/messaging.hub.ts|direct|MessagingChannelState|findUnique|read": [[125, "owner", "owner pipeline single sender (module STAY-DI: owner-only gap)"], [131, "owner", "owner pipeline single sender (module STAY-DI: owner-only gap)"]],
  "pl|messaging/messaging.hub.ts|direct|MessagingChannelState|upsert|write": [[128, "owner", "owner pipeline single sender (module STAY-DI: owner-only gap)"]],
  "pl|messaging/notification.bridge.ts|other|send|hub.send": [[37, "owner", "owner transport adapter (notification layer -> hub)"]],
  "pl|messaging/whatsapp/wa-store.ts|direct|WhatsappContactWindow|findUnique|read": [[10, "owner", "owner pipeline WhatsApp window/template store (follows hub)"]],
  "pl|messaging/whatsapp/wa-store.ts|direct|WhatsappContactWindow|updateMany|write": [[16, "owner", "owner pipeline WhatsApp window/template store (follows hub)"]],
  "pl|messaging/whatsapp/wa-store.ts|direct|WhatsappContactWindow|upsert|write": [[15, "owner", "owner pipeline WhatsApp window/template store (follows hub)"]],
  "pl|messaging/whatsapp/wa-store.ts|direct|WhatsappTemplate|findUnique|read": [[37, "owner", "owner pipeline WhatsApp window/template store (follows hub)"], [41, "owner", "owner pipeline WhatsApp window/template store (follows hub)"]],
  "pl|messaging/whatsapp/wa-store.ts|direct|WhatsappTemplate|update|write": [[44, "owner", "owner pipeline WhatsApp window/template store (follows hub)"]],
  "pl|messaging/whatsapp/wa-store.ts|direct|WhatsappTemplate|upsert|write": [[48, "owner", "owner pipeline WhatsApp window/template store (follows hub)"]],
  "pl|ops/control-center-customer-success.service.ts|direct|InboundEventInbox|findFirst|read": [[1032, "owner", "owner admin analytics"]],
  "pl|ops/control-center-customer-success.service.ts|direct|InboundEventInbox|groupBy|read": [[408, "owner", "owner admin analytics"], [415, "owner", "owner admin analytics"], [422, "owner", "owner admin analytics"], [1246, "owner", "owner admin analytics"], [1253, "owner", "owner admin analytics"], [1260, "owner", "owner admin analytics"]],
  "pl|ops/executive-dashboard.service.ts|direct|InboundEventInbox|count|read": [[807, "owner", "owner admin analytics"]],
  "pl|ops/internal-dashboards.service.ts|direct|CommunicationAttempt|aggregate|read": [[385, "owner", "owner admin analytics"]],
  "pl|ops/internal-dashboards.service.ts|direct|Communication|count|read": [[324, "owner", "owner admin analytics"], [457, "owner", "owner admin analytics"]],
  "pl|ops/ops.controller.ts|other|hub-state|hub.list": [[148, "owner", "owner admin view"]],
  "pl|ops/ops.controller.ts|other|hub-state|hub.simulate": [[153, "owner", "owner admin simulate"]],
  "pl|ops/ops.controller.ts|other|hub-state|hub.simulateDeliveries": [[155, "owner", "owner admin simulate"]],
  "pl|ops/ops.controller.ts|other|hub-state|hub.stats": [[144, "owner", "owner admin view"]],
  "pl|ops/ops.controller.ts|other|lib-call|engagement.messageLog": [[141, "owner", "owner admin view (engagement.messageLog)"]],
  "pl|passport-v2-g1/hub/hub.service.ts|direct|NotificationPreference|findMany|read": [[13, "g2", "getPreferences (library route step; alternative S5 unmount of passport-v2-g1)"]],
  "pl|patient/consent/preference-centre.service.ts|direct|NotificationPreference|findMany|read": [[55, "g2", "getPreferences"]],
  "pl|patient/consent/preference-centre.service.ts|direct|NotificationPreference|upsert|write": [[98, "g2", "setPreference"], [105, "g2", "setPreference"], [109, "g2", "setPreference"]],
  "pl|patient/consent/preference-centre.service.ts|other|lib-call|suppression.isSuppressed": [[63, "gap", "suppression-read"]],
  "pl|patient/consent/preference-centre.service.ts|other|lib-call|suppression.liftOwnOptOut": [[97, "gap", "suppression-write"]],
  "pl|patient/consent/suppression.service.ts|direct|CommunicationSuppression|count|read": [[47, "gap", "suppression-read/write (no comms-owner op)"], [54, "gap", "suppression-read/write (no comms-owner op)"]],
  "pl|patient/consent/suppression.service.ts|direct|CommunicationSuppression|updateMany|write": [[29, "gap", "suppression-read/write (no comms-owner op)"], [40, "gap", "suppression-read/write (no comms-owner op)"]],
  "pl|patient/consent/suppression.service.ts|direct|CommunicationSuppression|upsert|write": [[21, "gap", "suppression-read/write (no comms-owner op)"]],
  "pl|providers/providers.stores.ts|direct|ProviderOtp|create|write": [[44, "gap", "provider-otp"]],
  "pl|providers/providers.stores.ts|direct|ProviderOtp|findUnique|read": [[45, "gap", "provider-otp"]],
  "pl|providers/providers.stores.ts|direct|ProviderOtp|update|write": [[46, "gap", "provider-otp"]],
  "pl|qualification/qualification.service.ts|direct|DeviceModel|create|write": [[36, "owner", "owner admin qualification registry (S5-CAND unmount)"]],
  "pl|qualification/qualification.service.ts|direct|DeviceModel|findMany|read": [[15, "owner", "owner admin qualification registry (S5-CAND unmount)"]],
  "pl|qualification/qualification.service.ts|direct|DeviceModel|findUnique|read": [[53, "owner", "owner admin qualification registry (S5-CAND unmount)"]],
  "pl|webhooks/webhook-inbox.store.ts|direct|InboundEventInbox|create|write": [[29, "owner", "owner inbound inbox store (S5-CAND unmount)"]],
  "pl|webhooks/webhook-inbox.store.ts|direct|InboundEventInbox|deleteMany|write": [[34, "owner", "owner inbound inbox store (S5-CAND unmount)"]],
  "pl|webhooks/webhook-inbox.store.ts|direct|InboundEventInbox|findUnique|read": [[19, "owner", "owner inbound inbox store (S5-CAND unmount)"]],
  "pl|webhooks/webhook-inbox.store.ts|direct|InboundEventInbox|updateMany|write": [[28, "owner", "owner inbound inbox store (S5-CAND unmount)"], [33, "owner", "owner inbound inbox store (S5-CAND unmount)"], [39, "owner", "owner inbound inbox store (S5-CAND unmount)"]],
  "pl|webhooks/webhook-inbox.store.ts|direct|InboundEventInbox|upsert|write": [[24, "owner", "owner inbound inbox store (S5-CAND unmount)"]],
  "pl|webhooks/webhooks.service.ts|direct|InboundEventInbox|findMany|read": [[74, "owner", "owner admin inbound dead-letter view (S5-CAND)"]],
};

export const groupKeyDirect = (repo, file, s) => `${repo}|${file}|direct|${s.model}|${s.op}|${s.kind}`;
export const groupKeyOther = (s) => `${s.repo}|${s.file}|other|${s.kind}|${s.detail}`;

export function collectSites(raw) {
  const direct = [];
  for (const f of raw.files || []) {
    for (const s of f.sites || []) direct.push({ repo: f.repo, module: f.module, file: f.file, line: s.line, model: s.model, op: s.op, kind: s.kind, origin: 'direct' });
  }
  const other = (raw.otherSites || []).map((s) => ({ repo: s.repo, module: s.module, file: s.file, line: s.line, kind: s.kind, detail: s.detail, origin: 'other' }));
  return { direct, other };
}

export function assignDispositions(raw, rules = DISPOSITION_RULES) {
  const { direct, other } = collectSites(raw);
  const all = [...direct.map((s) => ({ ...s, key: groupKeyDirect(s.repo, s.file, s) })), ...other.map((s) => ({ ...s, key: groupKeyOther(s) }))];
  const groups = new Map();
  for (const s of all) {
    if (!groups.has(s.key)) groups.set(s.key, []);
    groups.get(s.key).push(s);
  }
  for (const arr of groups.values()) arr.sort((a, b) => a.line - b.line);
  const uncategorised = [];
  const usedKeys = new Set();
  for (const [key, arr] of groups) {
    const rt = [...(rules[key] || [])].sort((a, b) => a[0] - b[0]);
    usedKeys.add(key);
    const covSet = new Set(rt.map((r) => `${r[1]}${r[2]}`));
    const linesOk = covSet.size <= 1 || (rt.length === arr.length && rt.every((r, i) => r[0] === arr[i].line));
    const ok = rt.length === arr.length && linesOk;
    arr.forEach((s, i) => {
      if (ok) { s.coverage = rt[i][1]; s.target = rt[i][2]; }
      else { s.coverage = 'UNCATEGORISED'; s.target = 'no matching current rule'; uncategorised.push({ key, line: s.line, reason: rt.length !== arr.length ? `group size ${arr.length} != rule size ${rt.length}` : 'multi-coverage group shifted lines' }); }
    });
  }
  const staleRules = Object.keys(rules).filter((k) => !usedKeys.has(k)).sort();
  const byCov = (arr) => { const o = { notify: 0, g2: 0, owner: 0, gap: 0, UNCATEGORISED: 0 }; for (const s of arr) o[s.coverage] = (o[s.coverage] || 0) + 1; return o; };
  const directAll = all.filter((s) => s.origin === 'direct');
  const otherAll = all.filter((s) => s.origin === 'other');
  const fileMap = new Map();
  for (const s of all) {
    const fk = `${s.repo}|${s.module}|${s.file}`;
    if (!fileMap.has(fk)) fileMap.set(fk, { repo: s.repo, module: s.module, file: s.file, directRead: 0, directWrite: 0, send: 0, inbound: 0, hubState: 0, libCall: 0, models: new Set(), cov: { notify: 0, g2: 0, owner: 0, gap: 0, UNCATEGORISED: 0 } });
    const row = fileMap.get(fk);
    if (s.origin === 'direct') { if (s.kind === 'read') row.directRead++; else row.directWrite++; row.models.add(s.model); }
    else { if (s.kind === 'send') row.send++; else if (s.kind === 'inbound') row.inbound++; else if (s.kind === 'hub-state') row.hubState++; else if (s.kind === 'lib-call') row.libCall++; }
    row.cov[s.coverage] = (row.cov[s.coverage] || 0) + 1;
  }
  const fileSummary = [...fileMap.values()].map((r) => ({ ...r, models: [...r.models].sort() })).sort((a, b) => `${a.repo}:${a.file}`.localeCompare(`${b.repo}:${b.file}`));
  const ml = all.filter((s) => s.origin === 'direct' && s.model === 'MessageLog').map((s) => ({ repo: s.repo, module: s.module, file: s.file, line: s.line, op: s.op, kind: s.kind, coverage: s.coverage, target: s.target }));
  const result = {
    schema: 'ah-c2-p12-01-w1-callsites-current/1',
    generatedBy: '_docs/agent-onboarding/evidence/p12-01-w1-callsites-current.mjs',
    engine: raw.generatedBy,
    pins: raw.pins,
    labels: ['STATIC', 'CODE-READ', 'PROPOSAL'],
    modules: raw.modules,
    totals: {
      modulesWithDirectSites: new Set(directAll.map((s) => s.module)).size,
      modulesList: raw.modules.length,
      directSites: directAll.length,
      directReads: directAll.filter((s) => s.kind === 'read').length,
      directWrites: directAll.filter((s) => s.kind === 'write').length,
      directFiles: new Set(directAll.map((s) => `${s.repo}:${s.file}`)).size,
      rawSqlSites: raw.totals?.rawSqlSites ?? 0,
      rawSqlFiles: raw.totals?.rawSqlFiles ?? 0,
      otherSites: otherAll.length,
      sendSites: otherAll.filter((s) => s.kind === 'send').length,
      allSites: all.length,
      uncategorised: uncategorised.length,
      staleRules: staleRules.length,
      messageLogDirectSites: ml.length,
    },
    coverage: { direct: byCov(directAll), other: byCov(otherAll), all: byCov(all) },
    uncategorised,
    staleRules,
    fileSummary,
    messageLogSites: ml.sort((a, b) => `${a.repo}:${a.file}:${a.line}`.localeCompare(`${b.repo}:${b.file}:${b.line}`)),
    directSites: all.filter((s) => s.origin === 'direct').sort((a, b) => `${a.repo}:${a.file}:${a.line}`.localeCompare(`${b.repo}:${b.file}:${b.line}`)),
    otherSites: all.filter((s) => s.origin === 'other').sort((a, b) => `${a.repo}:${a.file}:${a.line}`.localeCompare(`${b.repo}:${b.file}:${b.line}`)),
  };
  result.ok = result.uncategorised.length === 0 && result.staleRules.length === 0;
  return result;
}

export function renderMarkdown(r) {
  const md = [];
  md.push('### Per-file W1 call-site summary (STATIC)', '', '| Repo | Module | File | Direct r | Direct w | Send | Inbound | Hub state | Lib call | Coverage (notify/g2/owner/gap) |', '|---|---|---|---:|---:|---:|---:|---:|---:|---|');
  for (const f of r.fileSummary) md.push(`| ${f.repo} | ${f.module} | \`${f.file}\` | ${f.directRead} | ${f.directWrite} | ${f.send} | ${f.inbound} | ${f.hubState} | ${f.libCall} | ${f.cov.notify}/${f.cov.g2}/${f.cov.owner}/${f.cov.gap} |`);
  md.push('', '### Direct sites covered by notify.send or needing G2 comms-owner ops (non-owner, non-gap listed fully below by target)', '', '| Coverage | Count (direct) | Count (other) | Target |', '|---|---:|---:|---|');
  const tmap = new Map();
  for (const s of [...r.directSites, ...r.otherSites]) {
    if (s.coverage !== 'notify' && s.coverage !== 'g2') continue;
    const k = `${s.coverage}|${s.target}`;
    const cur = tmap.get(k) || { c: s.coverage, t: s.target, d: 0, o: 0 };
    if (s.origin === 'direct') cur.d++; else cur.o++;
    tmap.set(k, cur);
  }
  for (const v of [...tmap.values()].sort((a, b) => a.c.localeCompare(b.c) || a.t.localeCompare(b.t))) md.push(`| ${v.c} | ${v.d} | ${v.o} | ${v.t.replace(/\|/g, '/')} |`);
  md.push('', '### Gap sites (not covered by notify.send or any G2 op; full list)', '', '| # | Repo | File:line | Origin / model or kind | Op / detail | Target / reason |', '|---:|---|---|---|---|---|');
  const gaps = [...r.directSites.filter((s) => s.coverage === 'gap').map((s) => ({ ...s, originLabel: `direct ${s.model}`, detailLabel: s.op })), ...r.otherSites.filter((s) => s.coverage === 'gap').map((s) => ({ ...s, originLabel: `other ${s.kind}`, detailLabel: s.detail }))].sort((a, b) => `${a.repo}:${a.file}:${a.line}`.localeCompare(`${b.repo}:${b.file}:${b.line}`));
  gaps.forEach((s, i) => md.push(`| ${i + 1} | ${s.repo} | \`${s.file}:${s.line}\` | ${s.originLabel.replace(/\|/g, '/')} | ${s.detailLabel.replace(/\|/g, '/')} | ${s.target.replace(/\|/g, '/')} |`));
  return md.join('\n') + '\n';
}

function runCli(argv) {
  const arg = (k) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined; };
  const mp = arg('--marketplace'), pl = arg('--platform');
  if (!mp || !pl) { console.error('usage: --marketplace <checkout> --platform <checkout> [--engine <scanner.mjs>] [--json out.json] [--md tables.md] [--quiet]'); process.exit(2); }
  const engine = path.resolve(arg('--engine') || DEFAULT_ENGINE);
  if (!fs.existsSync(engine)) { console.error(`engine not found: ${engine}`); process.exit(2); }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'p12-01-cur-'));
  let raw;
  try {
    const rawPath = path.join(tmp, 'raw.json');
    const cp = spawnSync(process.execPath, [engine, '--marketplace', path.resolve(mp), '--platform', path.resolve(pl), '--json', rawPath, '--allow-drift', '--quiet'], { encoding: 'utf8' });
    if (!fs.existsSync(rawPath)) { console.error(`engine produced no JSON (status ${cp.status}): ${cp.stderr}`); process.exit(2); }
    raw = JSON.parse(fs.readFileSync(rawPath, 'utf8'));
    raw.pins = {
      marketplace: execFileSync('git', ['-C', path.resolve(mp), 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
      platform: execFileSync('git', ['-C', path.resolve(pl), 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
    };
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  const result = assignDispositions(raw);
  result.engineScript = '_docs/separation/tools/ah-c2-p12-01-w1-callsites.mjs';
  result.engineBlob = execFileSync('git', ['hash-object', engine], { encoding: 'utf8' }).trim();
  if (arg('--json')) fs.writeFileSync(path.resolve(arg('--json')), JSON.stringify(result, null, 2) + '\n');
  if (arg('--md')) fs.writeFileSync(path.resolve(arg('--md')), renderMarkdown(result));
  if (!argv.includes('--quiet')) {
    console.log(`P12-01 current inventory pins: marketplace ${result.pins.marketplace} platform ${result.pins.platform}`);
    console.log(JSON.stringify({ totals: result.totals, coverage: result.coverage }));
    console.log(result.ok ? 'RESULT: OK (0 uncategorised, 0 stale rules)' : 'RESULT: FAIL (uncategorised or stale rules)');
  }
  process.exit(result.ok ? 0 : 1);
}

const isMain = (() => { try { return process.argv[1] && fs.realpathSync(fileURLToPath(import.meta.url)) === fs.realpathSync(process.argv[1]); } catch { return false; } })();
if (isMain) runCli(process.argv.slice(2));
