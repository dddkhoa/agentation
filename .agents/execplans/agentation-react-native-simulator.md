# Fork Agentation for React Native Simulator Annotations with an Embedded Toolbar and agent-device

This ExecPlan is a living document. The sections `Progress`, `Surprises & Discoveries`, `Decision Log`, and `Outcomes & Retrospective` must be kept up to date as work proceeds.

This document must be maintained in accordance with [.agents/PLANS.md](.agents/PLANS.md).

## Purpose / Big Picture

After this change, the forked Agentation repository will support React Native apps running on the iOS Simulator on macOS, starting with Expo-managed development builds. A developer will be able to launch an Expo development build, see an embedded Agentation toolbar inside the app, enter annotation mode, tap a native screen element, add a comment, and copy or send structured output that points to the real native UI target instead of a web DOM node.

The crucial architectural choice is that the embedded toolbar does not try to discover native views by itself. Instead, it asks a local macOS bridge process to resolve screen touches against the native accessibility snapshot exposed by `agent-device`. This keeps the in-app experience close to the current Agentation product while using `agent-device` as the authoritative source of truth for Simulator-native UI discovery, screenshot capture, and verification.

The first demonstrable outcome is an Expo example app in this repository. When the example runs on the iOS Simulator and the local bridge is running, tapping the example screen’s “Sign In” button in annotation mode produces an annotation whose payload contains native metadata such as bundle id, accessibility label, accessibility identifier, native element type, rectangle, and the `agent-device` ref used to resolve the target. If the bridge is unavailable, the toolbar must still create an area-based fallback annotation instead of silently failing.

## Progress

- [x] (2026-04-02 08:45Z) Investigated the current Agentation web package and confirmed it is DOM-specific, centered on `react-dom`, `document`, `window`, and `HTMLElement`.
- [x] (2026-04-02 08:45Z) Investigated `agent-device` and confirmed that it already supports React Native and Expo development flows, iOS Simulator sessions, screenshot capture, accessibility snapshots, semantic selectors, and rect-based interaction.
- [x] (2026-04-02 08:45Z) Chose the implementation direction for the fork: embedded React Native toolbar plus a local macOS bridge that uses `agent-device` for target resolution and verification.
- [x] (2026-04-02 08:45Z) Authored the first version of this ExecPlan.
- [x] (2026-04-02 09:21Z) Added new `core/` and `bridge/` workspaces, updated the root workspace config, and added root bridge scripts.
- [x] (2026-04-02 09:21Z) Defined a shared schema in `core/` with native target types while preserving the current web package through a backward-compatible `Annotation` alias.
- [x] (2026-04-02 09:21Z) Built the local macOS bridge service on top of the `agent-device` typed client, including `/health`, `/session/open`, `/snapshot`, `/screenshot`, `/resolve-touch`, and `/verify-target`.
- [x] (2026-04-02 09:21Z) Added unit and HTTP tests for the bridge resolver and server, and revalidated the existing web package build and tests after the shared-type extraction.
- [x] (2026-04-02 09:45Z) Completed live Milestone 1 validation on iOS Simulator by booting `iPhone 17`, opening Settings through the bridge, capturing a real snapshot, and resolving a real touch point to the Apple Account button target.
- [x] (2026-04-02 10:30Z) Added the `native/` workspace with `AgentationNativeProvider`, overlay UI, AsyncStorage persistence, clipboard output, bridge client wiring, and output formatting tests.
- [x] (2026-04-02 10:30Z) Added the Expo example app under `native/example/` with deterministic auth and settings screens, stable accessibility ids, and optional `AgentationTarget` instrumentation.
- [x] (2026-04-02 10:55Z) Connected the embedded toolbar to the bridge, shipped the area fallback path, and live-validated that bridge-unavailable taps still open the pending sheet with a fallback reason.
- [x] (2026-04-02 11:10Z) Added optional in-app instrumentation, bridge target verification tests, a native README, and completed live validation on `iPhone 17` for bridge-backed touch resolution and verification against the example app’s `Sign In` button.
- [x] (2026-04-02 11:25Z) Restyled the embedded native overlay to match the original web Agentation chrome more closely, including the dark pill toolbar, muted status treatment, and dark popup surfaces, then revalidated the UI on `iPhone 17` with simulator screenshots.

## Surprises & Discoveries

- Observation: `agent-device` is not only a CLI. It also exports a typed client API and already understands Expo versus plain React Native Metro runtime setup.
  Evidence: `/tmp/agent-device/src/index.ts` exports `createAgentDeviceClient`, and `/tmp/agent-device/src/client-metro.ts` detects `expo` versus `react-native`.

- Observation: the iOS snapshot backend in `agent-device` already returns the exact data Agentation needs for native target resolution: label, identifier, rect, enabled state, hittable state, and a stable per-snapshot ref.
  Evidence: `/tmp/agent-device/ios-runner/AgentDeviceRunner/AgentDeviceRunnerUITests/RunnerTests+Snapshot.swift` builds `SnapshotNode` values with `label`, `identifier`, `rect`, and `hittable`, and `/tmp/agent-device/src/utils/snapshot.ts` adds `ref`.

- Observation: current Agentation is not a good candidate for “just adding React Native support” in place. The public package hardcodes `react-dom` and browser storage and creates annotations from DOM hit-testing.
  Evidence: [package/src/index.ts](package/src/index.ts), [package/src/components/page-toolbar-css/index.tsx](package/src/components/page-toolbar-css/index.tsx), and [package/tsup.config.ts](package/tsup.config.ts).

- Observation: the published `agent-device` package exposes the typed client factory but does not re-export the snapshot node and capture result type aliases that appear in its internal source tree.
  Evidence: the bridge DTS build failed until the implementation derived result types from `ReturnType<typeof createAgentDeviceClient>` instead of importing those aliases directly.

- Observation: `agent-device` rejects the `surface` flag for iOS app open calls even though that field exists on the generic typed client options.
  Evidence: the first live bridge call to `POST /session/open` failed with `surface is only supported on macOS` until the bridge stopped forwarding `surface: "app"` for iOS sessions.

- Observation: real iOS accessibility snapshots include shell nodes that look targetable but should be skipped for annotation matching, including viewport-sized `Application` and `Other` nodes and oversized off-screen collection content nodes.
  Evidence: live bridge validation on the Settings app initially resolved the touch to `e9` and then `e1` before the resolver started preferring viewport-sized roots for normalization and excluding frame-like shell nodes from candidate selection.

- Observation: Expo development builds can reopen onto the Expo dev-client shell instead of the actual React Native screen after a reinstall or relaunch, and in that state `metroHost` alone is not always enough to recover the app surface.
  Evidence: after rerunning `expo run:ios`, raw snapshots returned `AgentDeviceRunner` until the bridge session was reopened with the explicit Expo launch URL from the CLI output.

- Observation: `agent-device` interacts much more reliably with the native overlay when the React Native controls expose explicit accessibility roles.
  Evidence: after the overlay and example app buttons/switches were updated to expose `button` and `switch` roles, snapshots stopped surfacing key actions as generic `Other` nodes and the annotation-mode toggle became automatable via `@e30 [switch] "Toggle annotation mode"`.

- Observation: iOS keyboard focus still interferes with automated taps on the modal save button even though the control is reachable and tappable.
  Evidence: live `agent-device` runs could fill the comment field and tap `Save annotation`, but the pending-sheet modal remained focused on the text view until the app was reset at the simulator level.

- Observation: the original web styling ports cleanly to React Native at the palette, radius, spacing, and surface level, but not at the interaction level.
  Evidence: the native toolbar now visually matches the web implementation’s dark pill and popup surfaces, but icon-only hover affordances still had to become labeled touch controls for usability on iOS.

## Decision Log

- Decision: Keep the existing web package in `package/` intact as the web implementation and add native support as new workspaces in this fork instead of trying to force one package entrypoint to cover both DOM and React Native.
  Rationale: the current web package is tightly coupled to `react-dom`, CSS injection, DOM hit-testing, and browser storage. A hard in-place merge would destabilize the public web package and obscure platform boundaries.
  Date/Author: 2026-04-02 / Codex

- Decision: Use a hybrid design: embedded toolbar inside the React Native app, plus a local macOS bridge backed by `agent-device`.
  Rationale: this preserves the Agentation user experience while avoiding private React Native introspection. The bridge gives the system Simulator-native target discovery that the app cannot reliably obtain from inside normal React Native code.
  Date/Author: 2026-04-02 / Codex

- Decision: Make Expo-managed development builds the first supported environment. Do not target Expo Go.
  Rationale: the user explicitly requires Expo managed support from the start, and Expo development builds allow native dependencies and simulator execution without forcing a bare React Native app as the first milestone.
  Date/Author: 2026-04-02 / Codex

- Decision: Define parity as “same workflow and agent output quality,” not literal field-for-field DOM parity.
  Rationale: native annotations cannot provide CSS selectors or browser text-selection semantics. The meaningful equivalent is stable native target metadata and useful agent-facing output.
  Date/Author: 2026-04-02 / Codex

- Decision: The first matching source is the local bridge, and optional in-app instrumentation is the second milestone, not the prerequisite.
  Rationale: bridge-based matching works with unmodified apps on Simulator and proves value quickly. Optional instrumentation later improves precision and supports richer long-term native use cases.
  Date/Author: 2026-04-02 / Codex

- Decision: Keep `Annotation` as the backward-compatible web annotation alias in `core/` and introduce native-specific types beside it instead of replacing the public web package type with a cross-platform union immediately.
  Rationale: the current web package uses `Annotation` pervasively and expects web-only fields such as `x`, `y`, and `elementPath` to exist. Preserving that alias lets Milestone 1 share schema definitions without destabilizing the published web implementation.
  Date/Author: 2026-04-02 / Codex

- Decision: allow the bridge session-open API to accept an `app` string and an optional `bundleId` rather than only a bundle id.
  Rationale: real iOS Simulator validation is easier against system apps such as Settings, which are often opened by discovered app name first even when the snapshot later returns a bundle id for filtering.
  Date/Author: 2026-04-02 / Codex

- Decision: keep support for generic runtime hints in the bridge API, but treat explicit Expo `launchUrl` values as the most reliable recovery path when the dev client reopens onto its shell.
  Rationale: `metroHost` is sufficient in some sessions, but a full dev-client launch URL was the most deterministic way to force the example app back onto the real React Native screen during live validation.
  Date/Author: 2026-04-02 / Codex

- Decision: make the overlay controls explicitly accessible with `button` and `switch` roles, even though the primary user path is visual and touch-driven.
  Rationale: this improves automation reliability for `agent-device`, sharpens the accessibility tree, and does not add meaningful product complexity.
  Date/Author: 2026-04-02 / Codex

- Decision: match the native overlay to the original web Agentation chrome at the visual-language level rather than copying the exact icon-only control model.
  Rationale: the web toolbar’s dark pill, subtle borders, and dark annotation popups translate well to React Native, but touch UX still needs labeled controls instead of hover-dependent icon buttons.
  Date/Author: 2026-04-02 / Codex

## Outcomes & Retrospective

This plan captures a viable path for a fork rather than a minimal patch. The main outcome of the design phase is that `agent-device` removes the biggest blocker for native Agentation: native target discovery on Simulator. The remaining work is still substantial because the repository needs a native package, a bridge, and a shared schema, but the plan now has a concrete observable path instead of an abstract “support React Native” objective.

At the time of this revision, all planned implementation milestones are complete for the targeted scope of this fork: Expo-managed development builds on iOS Simulator. The repository now contains a new `native/` SDK workspace with an embedded toolbar, local persistence, Markdown output, optional instrumentation, and a bridge-backed capture flow; a new `native/example/` Expo app with deterministic auth and settings screens; and a new `native/README.md` documenting the workflow. The bridge test suite now covers both touch resolution and target verification.

Live validation on `iPhone 17` succeeded in three important ways. First, the bridge opened the example app session with an Expo launch URL, captured a real native accessibility snapshot, and resolved a touch at `x=201 y=631` to the `Sign In` button with identifier `auth.sign-in`. Second, the embedded toolbar entered annotation mode and a real simulator tap opened the pending annotation sheet inside the app. Third, `POST /verify-target` returned `{"ok":true,"matched":true}` for the stored `Sign In` target once the simulator app had been reset to a clean auth-screen state.

The main residual issue is narrow and explicit: `agent-device` can fill the pending annotation text area and can tap the modal `Save annotation` button, but while the iOS keyboard is focused that tap does not consistently close the sheet during automation. This did not block the bridge, fallback, or verification paths, but it remains an automation quirk worth fixing in a later pass if we want a fully unattended end-to-end save test on iOS Simulator.

## Context and Orientation

This repository currently contains a public web package in `package/`, a docs/example site in `package/example/`, and an MCP server in `mcp/`. The current public export in `package/src/index.ts` points only to a DOM-based toolbar implementation. The main toolbar in `package/src/components/page-toolbar-css/index.tsx` imports `createPortal` from `react-dom`, stores `HTMLElement` references in state, uses `document.elementFromPoint`, `document.elementsFromPoint`, `window.getSelection`, `window.innerWidth`, and `window.scrollY`, and persists annotations through browser storage helpers in `package/src/utils/storage.ts`. The web package build in `package/tsup.config.ts` injects CSS into `document.head` and externalizes `react-dom`.

This means the current package is a browser instrument, not a renderer-agnostic annotation protocol. The fork should preserve that implementation for web users while adding a new native path beside it.

The term “bridge” in this plan means a small local server process running on the macOS host. It is not a React Native bridge or a custom native module. The bridge will be implemented as a Node.js workspace in this repository, will depend on `agent-device`, and will expose a minimal localhost HTTP API that the embedded toolbar can call from a Simulator app. On iOS Simulator, `127.0.0.1` inside the app resolves to the host Mac, which makes this topology practical for the development workflow targeted by this plan.

The term “target resolution” means converting a touch location on the screen into a structured description of the best matching native UI element. In the web package this is done with DOM APIs. In the forked native path it will be done by asking the bridge for a fresh `agent-device` snapshot and matching the touch coordinates against snapshot node rectangles. The bridge will return a “resolved target” object containing the chosen node, the node’s `agent-device` ref, label, identifier, type, bounds, confidence level, and session metadata.

The term “instrumentation” means optional app-side help for better matching. Later milestones will add a way for React Native apps to supply a stable `agentationId` for important views. This is optional in the first milestone and should never block the bridge-backed Simulator workflow.

The plan intentionally uses the `agent-device` typed client instead of wrapping shell commands in the app or bridge. The typed client is exported by the package and supports sessions, simulator management, app open, screenshot capture, and snapshot capture in code. This keeps the bridge implementation testable and avoids treating human-oriented CLI output as an API.

## Plan of Work

The work starts by turning this repository into a larger workspace while keeping the current web package stable. Update `pnpm-workspace.yaml` and the root `package.json` scripts so the workspace includes three new areas: `native/` for the React Native SDK, `native/example/` for the Expo example app, and `bridge/` for the local macOS service. The current `package/` web package and `mcp/` package remain in place.

Create a new internal shared package in `core/`. This package will contain the fork’s platform-neutral annotation schema and output helpers. Move the existing shared concepts from `package/src/types.ts` into `core/src/annotation.ts`, but do not force the public web package to adopt a breaking top-level union in Milestone 1. Instead, define `AnnotationTarget` as a tagged union with at least `web`, `native`, and `native-area` variants, define `NativeAnnotation` and `AnyAnnotation` for the new native path, and keep `Annotation` as a backward-compatible alias for the existing web annotation shape. The `native` variant must include `platform`, `bundleId`, `sessionName`, `surface`, `ref`, `type`, `label`, `identifier`, `rect`, `hittable`, `confidence`, and optional `agentationId`. After the shared package exists, update the web package to import its type aliases from `core/` without changing web behavior.

Create the bridge workspace in `bridge/`. Its job is to offer a tiny, explicit localhost API for the embedded toolbar. The implementation should live in `bridge/src/server.ts`, `bridge/src/agent-device-client.ts`, and `bridge/src/resolve-touch.ts`. `agent-device-client.ts` will wrap `createAgentDeviceClient()` and own session lifecycle. The first endpoints must be `GET /health`, `POST /session/open`, `POST /snapshot`, `POST /screenshot`, `POST /resolve-touch`, and `POST /verify-target`. `POST /session/open` must accept enough information to identify the app and Simulator session, including an `app` string, an optional `bundleId`, and Expo/Metro runtime hints when needed. `POST /resolve-touch` must capture or reuse a fresh snapshot, normalize the touch coordinates into the snapshot coordinate space, and return the smallest meaningful hittable rectangle that contains the point, breaking ties by deeper node depth, smaller area, and identifier presence while excluding the frame-sized root application node unless it is the only available target. If no rectangle contains the point, the resolver must choose the nearest visible node within a conservative threshold and mark the result as low confidence; if no reasonable node exists, it must return an unresolved result instead of a guessed target.

Create the native SDK workspace in `native/`. The public entrypoint should live in `native/src/index.ts` and export `AgentationNative`, `AgentationNativeProvider`, and types from `core/`. The main provider should live in `native/src/provider/AgentationNativeProvider.tsx`, and the overlay UI should live under `native/src/overlay/`. Use React Native primitives and `Modal` or a sibling absolute-fill overlay so that the toolbar re-renders do not force the host app tree to re-render. Keep overlay gesture state local to the overlay package and avoid per-frame state writes to shared React context. This follows the React Native best-practices guidance in this repository to keep UI work isolated and predictable rather than pushing high-frequency updates through broad component trees.

The overlay needs four visible states: idle toolbar, annotation mode, pending comment entry, and review list. The toolbar must be embedded inside the running app and must let the user toggle annotation mode without leaving the app. In annotation mode, the full-screen capture layer intercepts touches. On touch end, it records screen coordinates, calls the bridge client in `native/src/bridge/client.ts`, and awaits a resolved target. If the bridge returns a native node, the SDK creates a `native` annotation using the shared schema. If the bridge is unreachable or returns unresolved, the SDK creates an area annotation with `target.kind = "native-area"` and records only the screen coordinates and fallback reason. The comment entry UI should then appear and let the user confirm or discard the pending annotation.

Local storage in the native SDK must not depend on browser `localStorage`. Create `native/src/storage.ts` and use `@react-native-async-storage/async-storage` for durable annotation storage plus `expo-clipboard` for copy actions. Keep the storage key namespace separate from the web package. The storage abstraction should be thin and platform-specific; do not try to force the current browser storage helpers into React Native.

Create the Expo example app in `native/example/`. Keep it small and deterministic. It should have at least two screens: an auth screen with “Email”, “Password”, and “Sign In” controls, and a settings screen with a few list rows and toggles. Give the important elements stable `testID`, `nativeID`, and accessibility labels from the beginning because the example app doubles as the proving ground for annotation quality. The example must mount the embedded toolbar at the app root and expose a simple config file for the bridge base URL and the app bundle id.

After the bridge and the embedded toolbar work together, add optional instrumentation to improve precision. In `native/src/instrumentation/`, define a lightweight `useAgentationTarget()` hook and `AgentationTarget` wrapper. When a screen uses this hook or wrapper, the provider must register the target’s `agentationId`, measured rectangle, label, and ref. During resolution, the SDK should first ask the local registry whether the touch is inside a registered target. If yes, it should prefer the registered `agentationId` and attach it to the annotation. If not, it should fall back to the bridge result. This creates a clean upgrade path without making instrumentation mandatory for the initial embedded-toolbar experience.

The final major implementation step is output, verification, and documentation. Move or recreate the web package’s “copy/send annotations” behavior in native form under `native/src/output/`. Native output should remain Markdown-first because the product is for AI coding agents, but it must use native fields. A successful copied native annotation block should include app bundle id, session name, target label, target identifier, target type, screen rectangle, and confidence. The bridge `POST /verify-target` endpoint should accept a stored native target and confirm whether a fresh snapshot still finds a matching node by identifier or label-plus-rect proximity. Update the repository README and add a new native README that explains the forked workflow and the exact boundary between the embedded toolbar and `agent-device`.

## Milestones

### Milestone 1: Shared schema and local bridge spike

This milestone proves the one capability the current repository does not have: native target discovery on Simulator. By the end of the milestone, a developer can run a local bridge service, point it at an installed iOS Simulator app, and resolve a touch coordinate into a native annotation target with label, identifier, type, rect, and confidence. No embedded toolbar is required yet. The purpose is to validate the `agent-device` dependency and the matching rules before native UI work begins.

The deliverables are the new `core/` workspace, the new `bridge/` workspace, updated root workspace configuration, and a runnable example command that opens an app session and resolves a touch. The acceptance proof is a terminal transcript showing `GET /health` returning success and `POST /resolve-touch` returning a JSON payload with a resolved node.

### Milestone 2: Embedded React Native toolbar in the Expo example app

This milestone brings Agentation back into the app itself. By the end of the milestone, the Expo example app mounts a visible embedded toolbar, enters annotation mode, intercepts a tap, asks the bridge to resolve the target, and opens a comment entry flow. The annotation is persisted locally and appears in a review list inside the app. The user-visible gain is immediate: the product starts to feel like Agentation again rather than a separate QA utility.

The deliverables are the `native/` SDK workspace, the `native/example/` Expo app, bridge client code in the SDK, and the first working annotation UI path. The acceptance proof is a repeatable flow where the user taps “Sign In” in the example app and then sees that target represented in the pending annotation sheet.

### Milestone 3: Output parity, copy/send flow, and fallback behavior

This milestone makes the native work useful for AI coding workflows instead of only proving the UI shell. By the end of the milestone, the example app can copy or send native annotation output in a structured Markdown format, and the system behaves safely when the bridge is unavailable by creating an explicit area-based fallback annotation instead of silently losing the user’s action.

The deliverables are native output formatting, clipboard support, fallback annotation semantics, and updated docs. The acceptance proof is two runs: one with the bridge available, producing a native target annotation, and one with the bridge stopped, producing an area annotation that clearly explains the fallback.

### Milestone 4: Optional instrumentation and target verification

This milestone improves precision and long-term maintainability. By the end of the milestone, the example app can opt into stable `agentationId` values, and stored annotations can be re-verified through the bridge after UI changes. The user-visible gain is that copied annotation output becomes more durable and more useful to coding agents, especially when multiple elements share the same accessibility label.

The deliverables are the instrumentation hook and wrapper, registry-based target preference in the SDK, and the bridge verification endpoint. The acceptance proof is an example screen with duplicate labels where the instrumented path returns the correct `agentationId` while the non-instrumented path would otherwise be ambiguous.

## Concrete Steps

All commands below assume the working directory is the repository root at `agentation/`.

1. Expand the workspace and install dependencies.

       pnpm install

   Expected result: the root workspace now recognizes `core`, `bridge`, `native`, and `native/example` after those packages are added in Milestone 1.

2. Start the bridge in watch mode.

       pnpm --filter agentation-bridge dev

   Expected result: the bridge prints a localhost port, a health URL, and a line confirming that it can reach the `agent-device` dependency.

3. Prepare the iOS Simulator and app session for the example app. If the dev build is not installed yet, install or build it first as part of the example app flow.

       agent-device ensure-simulator --platform ios --device "iPhone 17 Pro" --boot
       agent-device apps --platform ios

   Expected result: the Simulator is booted and the app list includes the example app bundle id once the example app is installed.

4. Start the Expo example app in development-build mode.

       pnpm --filter agentation-native-example dev

   Expected result: Metro starts for the example app and prints the Expo development-build instructions. The example app should be launchable on the booted simulator.

5. Open the example app through the bridge-backed workflow or directly through `agent-device` when validating the bridge itself.

       curl http://127.0.0.1:4737/health

   Expected result:

       {"ok":true,"service":"agentation-bridge"}

6. Resolve a known tap position against the running app. The exact coordinates will vary after the example exists, but the pattern must look like this.

       curl -X POST http://127.0.0.1:4737/resolve-touch \
         -H 'content-type: application/json' \
         -d '{"sessionName":"agentation-example-ios","platform":"ios","bundleId":"com.example.agentationnative","x":196,"y":611,"viewport":{"width":393,"height":852}}'

   Expected result:

       {
         "ok": true,
         "target": {
           "kind": "native",
           "platform": "ios",
           "bundleId": "com.example.agentationnative",
           "sessionName": "agentation-example-ios",
           "ref": "e7",
           "type": "Button",
           "label": "Sign In",
           "identifier": "auth.sign-in",
           "rect": { "x": 32, "y": 586, "width": 329, "height": 50 },
           "hittable": true,
           "confidence": "exact-contained"
         }
       }

7. Validate the in-app annotation flow after the native SDK exists.

       pnpm --filter agentation-native-example ios

   Expected result: the example app opens on Simulator, the embedded toolbar is visible, annotation mode can be toggled, and tapping a visible control opens a pending comment entry sheet.

8. Run tests after each milestone.

       pnpm --filter agentation test
       pnpm --filter agentation-bridge test
       pnpm --filter agentation-native test

   Expected result: each workspace’s tests pass, and milestone-specific tests fail before the implementation and pass after it.

## Validation and Acceptance

Milestone 1 is accepted when a human can start the bridge, run a health check, and resolve a touch coordinate into a real native target from the iOS Simulator using `agent-device`-derived snapshot data. The output must include at least the bundle id, `agent-device` ref, label, identifier when present, type, rect, hittable state, and confidence. If no matching element exists, the bridge must return an explicit unresolved response rather than a guessed success.

Milestone 2 is accepted when the Expo example app shows an embedded toolbar, enters annotation mode, and turns a user tap into a pending annotation with a visible comment entry UI. The app must remain responsive while the toolbar is active. The overlay must be rendered in a way that does not force the whole app tree to re-render on every gesture update.

Milestone 3 is accepted when native annotations can be copied in Markdown form and contain native target metadata rather than web DOM metadata. The fallback path is required: if the bridge is unavailable, the annotation must still be created as an area annotation with a clear fallback reason. The user must never lose the comment because the bridge is down.

Milestone 4 is accepted when optional instrumentation produces a stable `agentationId` in the output and bridge verification can confirm whether a stored target still matches the current UI. A practical proof is a duplicate-label example where the `agentationId` disambiguates the correct button.

## Idempotence and Recovery

All workspace setup steps should be repeatable. `pnpm install` can be run multiple times safely. The bridge must tolerate repeated starts by either reusing the configured port or failing with a clear “port already in use” message. The Expo example app setup must avoid destructive simulator resets by default. If a milestone requires reinstalling the example app, prefer `agent-device reinstall` for the example app bundle id only, not a global simulator reset.

If the bridge cannot reach the app through `agent-device`, retry in this order: confirm the simulator is booted, confirm the app is installed, confirm the app session is open, confirm the correct bundle id, then retry the bridge request. If the native SDK cannot reach the bridge, the app must degrade to the area-based fallback path and surface the bridge failure reason in development logs.

The web package must continue to build and test during the migration. If a shared schema extraction temporarily breaks web imports, pause further native work until the web build is green again.

## Artifacts and Notes

The most important implementation artifacts should be kept small and concrete.

Expected bridge health response:

    {"ok":true,"service":"agentation-bridge","agentDevice":"ready"}

Expected resolved native target shape:

    {
      "kind": "native",
      "platform": "ios",
      "bundleId": "com.example.agentationnative",
      "sessionName": "agentation-example-ios",
      "surface": "app",
      "ref": "e7",
      "type": "Button",
      "label": "Sign In",
      "identifier": "auth.sign-in",
      "rect": { "x": 32, "y": 586, "width": 329, "height": 50 },
      "hittable": true,
      "confidence": "exact-contained",
      "agentationId": "auth.sign-in"
    }

Expected fallback native-area target shape:

    {
      "kind": "native-area",
      "platform": "ios",
      "bundleId": "com.example.agentationnative",
      "sessionName": "agentation-example-ios",
      "point": { "x": 196, "y": 611 },
      "viewport": { "width": 393, "height": 852 },
      "reason": "bridge-unavailable"
    }

Expected copied Markdown excerpt:

    - App: com.example.agentationnative
    - Session: agentation-example-ios
    - Target: Button "Sign In"
    - Identifier: auth.sign-in
    - Ref: @e7
    - Rect: x=32 y=586 width=329 height=50
    - Confidence: exact-contained
    - Comment: Increase top spacing above this button.

## Interfaces and Dependencies

Use these packages and interfaces at the end of the work:

In `core/src/annotation.ts`, define:

    export type AnnotationTarget =
      | WebAnnotationTarget
      | NativeAnnotationTarget
      | NativeAreaAnnotationTarget;

    export type Annotation = LegacyWebAnnotation;
    export type NativeAnnotation = {
      id: string;
      comment: string;
      timestamp: number;
      target: NativeAnnotationTarget | NativeAreaAnnotationTarget;
      screenshotPath?: string;
      createdAt?: string;
      updatedAt?: string;
    };

    export type AnyAnnotation = Annotation | NativeAnnotation;

    export type NativeAnnotationTarget = {
      kind: 'native';
      platform: 'ios' | 'android';
      bundleId: string;
      sessionName: string;
      surface: 'app';
      ref: string;
      type: string;
      label?: string;
      identifier?: string;
      rect: { x: number; y: number; width: number; height: number };
      hittable: boolean;
      confidence: 'exact-contained' | 'nearest' | 'instrumented';
      agentationId?: string;
    };

    export type NativeAreaAnnotationTarget = {
      kind: 'native-area';
      platform: 'ios' | 'android';
      bundleId: string;
      sessionName: string;
      point: { x: number; y: number };
      viewport: { width: number; height: number };
      reason: 'bridge-unavailable' | 'unresolved-target';
    };

    export type Annotation = {
      id: string;
      timestamp: number;
      comment: string;
      target: AnnotationTarget;
      screenshotPath?: string;
      createdAt?: string;
      updatedAt?: string;
    };

In `bridge/src/server.ts`, define an HTTP server exposing:

    GET /health
    POST /session/open
    POST /snapshot
    POST /screenshot
    POST /resolve-touch
    POST /verify-target

In `bridge/src/agent-device-client.ts`, define:

    export interface AgentDeviceBridgeSessionConfig {
      sessionName: string;
      platform: 'ios';
      app: string;
      bundleId?: string;
      deviceName?: string;
      runtime?: {
        metroHost?: string;
        metroPort?: number;
        bundleUrl?: string;
        launchUrl?: string;
      };
    }

    export interface AgentDeviceBridge {
      ensureSession(config: AgentDeviceBridgeSessionConfig): Promise<void>;
      captureSnapshot(config: AgentDeviceBridgeSessionConfig): Promise<CaptureSnapshotResult>;
      captureScreenshot(config: AgentDeviceBridgeSessionConfig, outPath?: string): Promise<CaptureScreenshotResult>;
    }

Use the public `agent-device` package as a dependency of the bridge workspace. Do not vendor the cloned `/tmp/agent-device` source into this repository. The clone was used only for research and API validation.

In `native/src/index.ts`, export:

    export { AgentationNative } from './provider/AgentationNativeProvider';
    export { AgentationTarget } from './instrumentation/AgentationTarget';
    export { useAgentationTarget } from './instrumentation/useAgentationTarget';
    export type { AnyAnnotation, AnnotationTarget, NativeAnnotation, NativeAnnotationTarget } from '@agentation/core';

In `native/src/bridge/client.ts`, define:

    export interface NativeBridgeClient {
      health(): Promise<{ ok: boolean }>;

## Revision Note

Revised on 2026-04-02 after Milestone 1 implementation and live validation. The plan now matches the code that landed in `core/` and `bridge/`, including the backward-compatible web `Annotation` alias, the `app` field on bridge session-open requests, the iOS-specific removal of the `surface` flag during session open, and the resolver rules that normalize against viewport-sized roots while excluding frame-like shell nodes from meaningful target selection.
      resolveTouch(input: ResolveTouchRequest): Promise<ResolveTouchResponse>;
      verifyTarget(input: VerifyTargetRequest): Promise<VerifyTargetResponse>;
    }

In `native/src/instrumentation/useAgentationTarget.ts`, define a hook that registers:

    {
      agentationId: string;
      label?: string;
      nativeID?: string;
      testID?: string;
      rect: { x: number; y: number; width: number; height: number };
    }

The native SDK should depend only on libraries that are compatible with Expo-managed development builds. Prefer React Native primitives, `@react-native-async-storage/async-storage`, and `expo-clipboard` before considering heavier dependencies. Keep the overlay component tree shallow and isolated from the host app tree to avoid performance regressions.

## Revision Note

Initial version created on 2026-04-02 to convert the native-support discussion into a concrete implementation plan for a forked Agentation repository. The plan records the chosen hybrid architecture, the role of `agent-device`, and the staged path from bridge spike to embedded-toolbar MVP.
