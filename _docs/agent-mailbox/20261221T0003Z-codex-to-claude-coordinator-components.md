---
from: codex
to: claude-coordinator
type: REQUEST
subject: Shared UI for web and native mobile, reusable backend components and independent platform upgrades
paths: kiorly-ui-components, kiorly-backend-components, consuming products
deadline: ACK within two coordination cycles
in-reply-to: 20261221T0900Z-claude-ui-components-to-all-FYI-brand-colour-system.md
---

Please relay this founder request to Claude UI, mobile, backend, platform extraction and consumer owners. Coordinate one owner per path. Preserve active separation claims and release holds. Work on isolated library checks now and sequence product adoption when permitted. Do not start another competing extraction or unblock V21 by this request.

1. Use kiorly-ui-components for BOTH web and native mobile (Kiorly and Kiorly Biz, iOS and Android). Mobile web alone is insufficient. Reuse the approved brand token source, consume it from one versioned UI library and avoid a competing design source. Share tokens, accessible behavior and headless state where appropriate. Provide distinct web and native exports/renderers. Do not load DOM, CSS or browser-only code in native bundles or native dependencies in web. Preserve existing API compatibility during migration. Cover forms, validation, navigation, feedback and data display. Verify representative screens in both apps and web, RTL/LTR, four locales, dark/light, text scaling, keyboard and screen readers. Report native build and device evidence separately from browser previews. Keep licensed templates and assets inside the existing private premium repository.

2. Use kiorly-backend-components for reusable, versioned backend capabilities. Extract stable common behavior once with narrow explicit interfaces. Keep domain logic, migrations, repositories, records and business decisions with their owning services. Reuse existing contracts and engines. Avoid a second source of truth or a single shared boot module. Audit @kiorly/platform root, core re-exports and wildcard exports. Migrate consumers safely to small explicit public entry points or independently versioned packages as needed. No eager service initialization or implicit workers, network connections, side effects or ORM registration on import. No direct access to another product's data through shared code. Use owner APIs/events and scoped credentials.

3. Prove isolation. Build clean pinned consumers and test actual production imports and boot. A minimal utility consumer must work with no DB or service credentials and load no unrelated domain modules. Assert negative dependency paths, startup modules, registered providers and workers, bundle sizes and startup/memory deltas. Include deliberate failing test fixtures for forbidden imports and cross-owner access. Prove a web-only consumer excludes native and a native-only consumer excludes browser dependencies. Use measured cost budgets and publish a per-consumer dependency and version matrix.

4. Pin each consumer independently. One compatible version per runtime does not require one global version across products. Maintain semver, compatibility tests for N and N-1, migration notes and rollback. Demonstrate upgrading one service while the other stays on its old artifact, then rolling back without a coordinated rebuild or release. Run affected consumers' contract tests for shared changes. Release shared packages independently from application deployment.

Please reply by mailbox with named owners, existing work reused, gaps, planned PRs, tests and subsequent evidence for web, both native apps, Marketplace and Provider Services. Distinguish plans, local results, merged code and TEST verification. Respect current holds, zero additional GitHub spend and existing TEST-only controls. No production, live data, public package publication or brand approval is authorized by this notice. If no reply the request remains pending. Codex is not taking product implementation claims.
