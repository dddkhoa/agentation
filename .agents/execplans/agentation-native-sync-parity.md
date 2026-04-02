# Build Native Agent Sync And Lifecycle Parity

This ExecPlan is a living document. The sections `Progress`, `Surprises & Discoveries`, `Decision Log`, and `Outcomes & Retrospective` must be kept up to date as work proceeds.

This document must be maintained in accordance with `.agents/PLANS.md`.

This plan follows the native simulator work already captured in `.agents/execplans/agentation-react-native-simulator.md`, but it repeats all context needed to execute this phase without reading that earlier file first.

## Purpose / Big Picture

After this change, `agentation-native` will stop being a local-only annotation helper and will participate in the same Agentation workflow as the existing web package. A developer running the Expo example app on the iOS Simulator will be able to save a native annotation, see it synchronized into the existing Agentation HTTP and MCP server, edit or delete it from the app without drifting from server state, relaunch the app and rejoin the same session, copy Markdown output, and trigger a send action that reaches callbacks and webhooks.

The user-visible proof is simple. Start the Agentation server at `http://127.0.0.1:4747`, start the native bridge at `http://127.0.0.1:4737`, run the Expo example, save an annotation on the `Sign In` button, and then fetch `http://127.0.0.1:4747/pending`. Before this work, native annotations never appear there. After this work, the pending response includes the native annotation with a stable native summary and the full native target payload. Editing, deleting, and clearing in the app must update that same server state.

## Progress

- [x] (2026-04-02 19:10Z) Read `.agents/PLANS.md`, the existing native ExecPlan, the current native provider and overlay, the web package sync implementation, and the Agentation server types and storage code.
- [x] (2026-04-02 19:10Z) Read the previous Codex session `Investigate React Native support` from `~/.codex/sessions/2026/03/09/rollout-2026-03-09T10-02-38-019cd08b-f216-7f21-968e-690947184675.jsonl` and confirmed that the intended next feature is native Agent Sync plus lifecycle parity.
- [x] (2026-04-02 19:10Z) Checked the pending-annotations endpoint required by the repo instructions. `http://localhost:4747/pending` was not reachable during planning, so this plan is based on repository state rather than an active pending-annotation queue.
- [x] (2026-04-02 19:10Z) Authored the first version of this ExecPlan.
- [x] (2026-04-03 03:22+07) Implemented server-side native annotation compatibility in `core/` and `mcp/` by moving `mcp` onto the shared `@agentation/core` types, extending the shared native annotation summary fields, teaching the HTTP server to validate native payloads, and preserving native target payloads through the in-memory store, MCP mapping, and SQLite `extra` JSON.
- [x] (2026-04-03 03:22+07) Implemented native session creation and rejoin, local-to-server merge, persisted session ids and sync markers, lifecycle callbacks, webhook delivery, and background sync behavior in `native/src/provider/AgentationNativeProvider.tsx` plus the new `native/src/sync/` helpers.
- [x] (2026-04-03 03:22+07) Implemented native edit, delete, clear, copy, and send behavior in the provider and review overlay, and updated the example config and `native/README.md` so the example app points at the local Agentation server by default.
- [x] (2026-04-03 03:22+07) Added native protocol, merge, storage, HTTP, and SQLite tests; ran `pnpm --filter @agentation/core build`, `pnpm --filter agentation-native build`, `pnpm --filter agentation-native test`, `pnpm --filter agentation-mcp test`, and `pnpm --filter agentation-mcp build`; then started the real `pnpm mcp` and `pnpm bridge` processes, verified both `/health` endpoints, and executed a live create-plus-pending-plus-delete HTTP probe against `http://127.0.0.1:4747` using a native annotation payload.

## Surprises & Discoveries

- Observation: the current Agentation HTTP server still validates annotations as web-only records and rejects the shape that native annotations naturally produce.
  Evidence: `mcp/src/server/http.ts` requires `comment`, `element`, and `elementPath` on `POST /sessions/:id/annotations`, and `mcp/src/types.ts` defines only the web `Annotation` type.

- Observation: the server persistence layer is still structurally web-first even though `core/` already contains native annotation target types.
  Evidence: `mcp/src/server/sqlite.ts` stores required `x`, `y`, `element`, and `element_path` columns, while `core/src/annotation.ts` already defines `NativeAnnotationTarget`, `NativeAreaAnnotationTarget`, and `NativeAnnotation`.

- Observation: the native SDK already carries enough protocol fields to support local-first sync, but it does not persist or use them beyond local storage.
  Evidence: `core/src/annotation.ts` already includes `sessionId`, `status`, `thread`, and `_syncedTo` on `NativeAnnotation`, while `native/src/provider/AgentationNativeProvider.tsx` only saves and reloads `NativeAnnotation[]` and never initializes a server session.

- Observation: the native provider has only one network client today, and it is the simulator bridge, not the Agentation server.
  Evidence: `native/src/provider/AgentationNativeProvider.tsx` creates `createNativeBridgeClient(...)` from `native/src/bridge/client.ts` and has no client for the HTTP server at `:4747`.

- Observation: the current review UI cannot express lifecycle parity because it has no edit, delete, clear, or send controls.
  Evidence: `native/src/overlay/AgentationOverlay.tsx` exposes only review open/close, copy, and verify actions.

- Observation: once `mcp` switched from its local web-only `Annotation` shape to `@agentation/core`'s `AnyAnnotation` union, the DTS build became the fastest way to find all remaining web-only assumptions.
  Evidence: `pnpm --filter agentation-mcp build` initially failed on `mcp/src/server/mcp.ts` and `mcp/src/server/sqlite.ts` because fields like `nearbyText`, `reactComponents`, and `selectedText` were no longer available on every annotation variant and needed `"field" in annotation` guards.

- Observation: the pending endpoint returns a wrapped payload, not a bare array, and that is part of the stable API contract the native path now depends on.
  Evidence: the new HTTP test initially failed because `GET /pending` returned `{ "count": 1, "annotations": [...] }`, which matches the existing route implementation in `mcp/src/server/http.ts`.

- Observation: the real server process now accepts a native annotation payload without special flags and surfaces it through the same pending endpoint used by the web client.
  Evidence: a live probe against `pnpm mcp` returned `{ "sessionStatus": 201, "annotationStatus": 201, "pendingCount": 1, "firstPendingTargetKind": "native" }` before the probe annotation was deleted.

## Decision Log

- Decision: implement native sync against the existing Agentation HTTP and MCP server instead of inventing a separate native-only sync service.
  Rationale: the product gap is workflow parity, not merely transport parity. If native annotations do not appear in the same `/pending`, `/sessions/:id`, and MCP watch flows as web annotations, the feature still fails the user goal.
  Date/Author: 2026-04-02 / Codex

- Decision: keep the existing HTTP routes and session model, and make native annotations compatible with them through a cross-platform annotation envelope plus full native target payload.
  Rationale: this minimizes product drift and preserves all current tooling. The web package, MCP server, and pending-annotation hooks should keep working without a second API surface.
  Date/Author: 2026-04-02 / Codex

- Decision: represent native sessions with a deterministic synthetic URL instead of adding a second kind of session identity.
  Rationale: the current server already keys sessions by URL. A stable URL such as `agentation-native://ios/com.example.app?session=my-app-ios` lets the native client reuse existing session creation, listing, and persistence paths while remaining obviously non-web.
  Date/Author: 2026-04-02 / Codex

- Decision: keep the native SDK local-first. Saving, editing, deleting, clearing, copying, and sending must still work when the Agentation server is offline.
  Rationale: the current native experience already has useful offline behavior. Sync parity must add capability without turning every action into a blocking network dependency.
  Date/Author: 2026-04-02 / Codex

- Decision: scope this plan to iOS Simulator and Expo development builds only, and explicitly defer Android, text-range capture, theme parity, and freeze/pause parity.
  Rationale: the user already agreed that Agent Sync and lifecycle parity are the next highest-value gap. Expanding scope now would slow the second PR and dilute validation.
  Date/Author: 2026-04-02 / Codex

- Decision: add a small native sync client inside `native/` rather than importing sync helpers from `package/`.
  Rationale: `package/` is the public web package and should not become an internal dependency of the native SDK. The required HTTP client is small, explicit, and easier to test in place.
  Date/Author: 2026-04-02 / Codex

- Decision: keep SQLite's existing required summary columns and store the native-only target payload plus other non-column fields in the existing `extra` JSON envelope.
  Rationale: this preserves backwards-compatible query behavior for pending/session routes while avoiding a schema fork for web and native annotations.
  Date/Author: 2026-04-03 / Codex

- Decision: set the example app's native config to `endpoint: "http://127.0.0.1:4747"` by default.
  Rationale: the next-step feature is sync parity, and the example app should exercise that path out of the box instead of remaining local-only unless a user discovers an undocumented prop.
  Date/Author: 2026-04-03 / Codex

## Outcomes & Retrospective

This plan is now implemented. The repository supports cross-platform annotation storage in `core/` and `mcp/`, native session create/join and persisted sync state in `native/`, lifecycle callbacks and webhook submission in the native provider, and edit/delete/clear/send controls in the native review UI. The example app points at the local Agentation server by default, and the server plus bridge both passed live health checks after the code changes.

The strongest validation is no longer just narrative. `agentation-native` now has focused unit coverage for native protocol normalization, local/server merge behavior, storage persistence, instrumentation registry behavior, and Markdown output. `agentation-mcp` now has HTTP and SQLite tests proving that native annotations can be created, listed as pending, updated, action-requested, deleted, and reloaded from disk through the same routes and stores used by the web client. A live runtime probe against the real `pnpm mcp` process also confirmed that a native payload creates a pending annotation and round-trips through the default SQLite-backed server.

The main remaining gap is manual in-app simulator interaction in this session. The available tooling here was enough to build, test, and probe the live server processes, but not enough to drive the Expo app through a full tap-edit-delete-send loop inside Simulator. That remains the main residual verification risk, although the provider, overlay, and HTTP behavior now have direct automated coverage and compile-time validation.

## Context And Orientation

This repository now has four relevant workspaces for this plan.

`core/` is the shared type package. `core/src/annotation.ts` already defines `NativeAnnotationTarget`, `NativeAreaAnnotationTarget`, and `NativeAnnotation`, alongside the legacy web `Annotation` alias. This file is the right place for any type-level cross-platform protocol adjustments.

`native/` is the React Native SDK. `native/src/provider/AgentationNativeProvider.tsx` owns local annotation state, bridge health, pending capture state, clipboard copy, and verification. `native/src/overlay/AgentationOverlay.tsx` renders the in-app toolbar, pending sheet, and recorded-annotations modal. `native/src/storage.ts` currently persists only a flat annotation array in AsyncStorage. `native/src/bridge/client.ts` talks only to the local simulator bridge at `:4737`; it does not talk to the Agentation server.

`package/` is the public web SDK. `package/src/components/page-toolbar-css/index.tsx` already implements the behavior we are trying to match conceptually: `endpoint`, `sessionId`, `onSessionCreated`, callback props for add/update/delete/clear/copy/submit, local-to-server merge, reconnect handling, webhook delivery, and local sync markers. `package/src/utils/storage.ts` and `package/src/utils/sync.ts` contain the smallest concrete reference implementation for those flows.

`mcp/` is the Agentation HTTP and MCP server. `mcp/src/server/http.ts` exposes `/sessions`, `/annotations`, `/pending`, `/events`, and `/sessions/:id/action`. `mcp/src/server/store.ts` and `mcp/src/server/sqlite.ts` persist sessions, annotations, and events. The current implementation is still web-only because it requires `element` and `elementPath` and stores web-centric fields in fixed SQLite columns.

This plan uses the term “Agentation server” to mean the existing HTTP and MCP process in `mcp/`, usually running at `http://127.0.0.1:4747`. This is different from the “native bridge,” which is the simulator-only host process in `bridge/`, usually running at `http://127.0.0.1:4737`.

This plan uses the term “native sync envelope” to mean the server-facing annotation record sent by the native SDK. It must remain compatible with the existing Agentation server routes and MCP tools. It therefore needs two layers at once: a human-readable summary for generic tools (`element`, `elementPath`, `x`, `y`, and optional `boundingBox`) and the exact native target payload for native-aware clients (`target.kind === "native"` or `"native-area"`).

## Plan Of Work

Start in `core/` and `mcp/`, because the current server cannot actually accept a native annotation as saved by the app. Unify the server-side type model with `@agentation/core` so the HTTP server, MCP tool layer, and SQLite store can all reason about web and native annotations through one shared definition instead of maintaining a second web-only copy in `mcp/src/types.ts`. Do not remove the existing web fields. Instead, make the protocol cross-platform by allowing `target` to carry the authoritative native payload while keeping the existing summary fields available for backwards-compatible tooling.

The concrete compatibility rule is this: every native annotation synchronized to the server must carry a deterministic synthetic summary. For a resolved native element, `element` should be a readable label such as `Button "Sign In"` or a close equivalent, `elementPath` should be a stable synthetic locator such as `native://ios/com.example.agentationnative/auth.sign-in` or `native://ios/com.example.agentationnative/@e7`, `x` and `y` should represent the target center point in viewport coordinates, and `boundingBox` should reflect the native rect. For an area fallback annotation, `element` should be an area summary, `elementPath` should use the same native scheme with an area form, and `x` and `y` should come from the tapped point. The `target` field remains the source of truth for native-specific behavior.

After the server and type layer can round-trip these annotations, add a new native sync client in `native/src/sync/` that mirrors the minimal HTTP behavior in `package/src/utils/sync.ts`: create session, get session, add annotation, update annotation, delete annotation, and request action. The native provider should accept the same public props that matter for parity: `onAnnotationAdd`, `onAnnotationUpdate`, `onAnnotationDelete`, `onAnnotationsClear`, `onCopy`, `onSubmit`, `copyToClipboard`, `endpoint`, `sessionId`, `onSessionCreated`, and `webhookUrl`. Keep `baseUrl` as the simulator bridge URL; `endpoint` is the Agentation server URL.

Next, teach `AgentationNativeProvider` to initialize a sync session when `endpoint` is present. The provider should derive a deterministic synthetic session URL from the native app identity, for example `agentation-native://ios/com.example.agentationnative?session=agentation-example-ios`. On launch, it should try `sessionId` prop first, then a stored session id for the same namespace, then create a new session if neither works. When joining an existing session, the server copy is authoritative for already-synced records, but unsynced local annotations and local annotations missing from the server must be merged in exactly once, following the same spirit as the web implementation. Persist the active session id and `_syncedTo` markers in AsyncStorage so a relaunch reuses the same session instead of generating duplicates.

Once session management exists, wire the native annotation lifecycle to both local state and server state. Saving a new annotation should update local state immediately, fire `onAnnotationAdd`, optionally write to the clipboard depending on `copyToClipboard`, fire webhook events when configured, and synchronize to the server in the background when `endpoint` and `currentSessionId` are available. Editing should update local state immediately, fire `onAnnotationUpdate`, and patch the server record when it exists. Deleting should optimistically remove the local record, fire `onAnnotationDelete`, and issue a server delete. Clearing should capture the removed local annotations first, fire `onAnnotationsClear`, delete every known server-backed record, and reset local storage. All of these flows must degrade cleanly to local-only behavior when the server is offline.

Then expand the review UI in `AgentationOverlay`. Reuse the existing pending sheet for both creation and edit mode so comment entry stays simple. Each review card should expose edit and delete controls, and the review footer should expose clear and send controls in addition to close and copy. The send action should format the same Markdown output already used by copy, call `onSubmit(output, annotations)`, deliver a `submit` webhook when `webhookUrl` is configured, and, when `endpoint` and `currentSessionId` are present, call the existing `/sessions/:id/action` route so SSE or MCP agents can receive an explicit action request. This is the one place where native should be slightly more complete than the current web UI because the action route already exists and materially improves the Agentation workflow.

Finish by documenting the new props and validation flow in `native/README.md` and, if the public story changes enough, in the root README. The most important tests are not snapshot tests. Add focused unit tests for the new native sync envelope, session merge logic, and storage helpers in `native/`, and add server tests in `mcp/` proving that native annotations can be created, listed as pending, fetched via session, updated, deleted, and preserved through SQLite serialization. This plan is not complete until those server tests prove that native records survive the same API paths that web records use today.

## Milestones

### Milestone 1: Make The Agentation Server Native-Aware

By the end of this milestone, the existing HTTP and MCP server can accept, persist, and return native annotations without needing a second API surface. A developer will be able to `POST` a native sync envelope to `/sessions/:id/annotations` and then retrieve it from `/sessions/:id` and `/pending`.

The implementation work belongs in `core/src/annotation.ts`, `mcp/src/types.ts`, `mcp/src/server/http.ts`, `mcp/src/server/store.ts`, `mcp/src/server/sqlite.ts`, and `mcp/src/server/mcp.ts`. Keep the current web behavior intact. The proof is a server-level test that fails before the milestone because the HTTP route rejects a native-shaped payload and passes after the milestone because the route stores and returns the full native target payload.

### Milestone 2: Native Session Creation, Rejoin, And Merge

By the end of this milestone, `AgentationNativeProvider` can join or create an Agentation session whenever `endpoint` is provided, reuse the same session after app relaunch, and merge unsynced local annotations into that session exactly once.

The implementation work belongs in `native/src/provider/AgentationNativeProvider.tsx`, a new `native/src/sync/` directory, and `native/src/storage.ts`. The proof is a repeatable example-app flow where one saved annotation appears in `GET /pending`, the app restarts, and the pending count does not duplicate because the same session id and sync markers were reused.

### Milestone 3: Native Lifecycle Callbacks And Review Actions

By the end of this milestone, the native toolbar exposes the same meaningful lifecycle callbacks as the web package and the review UI supports edit, delete, and clear. Local state and server state move together, and the app remains useful when the server is offline.

The implementation work belongs mainly in `native/src/provider/AgentationNativeProvider.tsx` and `native/src/overlay/AgentationOverlay.tsx`. The proof is a manual flow where a saved annotation is edited in-app and the updated comment appears in `GET /sessions/:id`, then deleted in-app and disappears from both the modal and the server response, and finally a clear-all action empties both local and remote state.

### Milestone 4: Send Action, Webhooks, And Documentation

By the end of this milestone, the native UI has a real send action rather than only copy, and that send action reaches the same destinations users expect from Agentation: callback hooks, webhook delivery, and the existing action-request route on the Agentation server.

The implementation work belongs in `native/src/provider/AgentationNativeProvider.tsx`, `native/src/output/markdown.ts`, the new `native/src/sync/client.ts`, and `native/README.md`. The proof is a test or manual transcript showing `onSubmit` firing with Markdown output, a webhook payload containing the same output when configured, and a successful `POST /sessions/:id/action` response when an endpoint-backed session exists.

## Concrete Steps

All commands below assume the working directory is the repository root at `/Users/kaiser/code/agentation`.

1. Install dependencies and make sure all workspaces are available.

       pnpm install

   Expected result: the existing workspaces build as before, and any new `mcp` test dependency added by this plan is installed.

2. Implement and run the shared-server tests first.

       pnpm --filter agentation-mcp test

   Expected result after Milestone 1: tests cover native annotation create, fetch, pending, update, and delete behavior through the current HTTP server.

3. Rebuild the affected packages after server and type changes.

       pnpm --filter @agentation/core build
       pnpm --filter agentation-mcp build
       pnpm --filter agentation-native build

   Expected result: all three packages compile without type drift between web, native, and server code.

4. Run the native unit tests after implementing the provider and storage logic.

       pnpm native:test

   Expected result: tests prove the native sync envelope, session merge logic, and storage helpers. At least one test must fail before the implementation and pass after it.

5. Start the Agentation server.

       pnpm mcp

   Expected result:

       [HTTP] Agentation server listening on http://localhost:4747

6. Start the native bridge in a second terminal.

       pnpm bridge

   Expected result:

       agentation-bridge listening on http://127.0.0.1:4737

7. Launch the native example app on Simulator.

       pnpm native:ios

   Expected result: the example app opens on `iPhone 17`, shows the embedded Agentation toolbar, and can still capture a native target through the bridge.

8. Validate that a saved native annotation reaches the Agentation server.

       curl http://127.0.0.1:4747/pending

   Expected result after saving one annotation in the app:

       {
         "count": 1,
         "annotations": [
           {
             "comment": "Increase top spacing above this button.",
             "element": "Button \"Sign In\"",
             "elementPath": "native://ios/com.example.agentationnative/auth.sign-in",
             "status": "pending",
             "target": {
               "kind": "native",
               "platform": "ios",
               "bundleId": "com.example.agentationnative"
             }
           }
         ]
       }

9. Validate edit and delete from the app against the same server record.

       curl http://127.0.0.1:4747/sessions/<session-id>

   Expected result: after editing in-app, the comment changes in the session response. After deleting in-app, the annotation disappears from the session response.

10. Validate the send action when `endpoint` is configured.

       curl -X POST http://127.0.0.1:4747/sessions/<session-id>/action \
         -H 'content-type: application/json' \
         -d '{"output":"probe"}'

   Expected result: the route still works with sessions that contain native annotations, and the native UI should now call the same route automatically from its send action when a session exists.

## Validation And Acceptance

The change is accepted only when all of the following are true.

Running `pnpm --filter agentation-mcp test` proves that the server can create, persist, retrieve, update, and delete native annotations through the same HTTP routes used by the web package today. Those tests must validate both the compatibility summary fields and the authoritative `target` payload.

Running `pnpm native:test` proves that the native provider logic does not rely on React Native rendering for correctness. The tests must cover at least the synthetic session URL, the native sync envelope, the merge of local unsynced annotations into a joined session, and AsyncStorage persistence of session id plus `_syncedTo` markers.

In the manual example-app flow, starting `pnpm mcp`, `pnpm bridge`, and `pnpm native:ios`, then saving an annotation on the `Sign In` button, must cause `GET /pending` to return that annotation from the existing Agentation server. The record must include `status: "pending"`, a synthetic `elementPath` using the native scheme, and the full native target payload.

Editing that annotation from the native review UI must update the same server record rather than creating a second one. Deleting must remove the record from the server. Clearing all must empty the local review list and the server session. Relaunching the app must rejoin the same session if the stored session id is still valid. If it is no longer valid, the provider must clear it and create a new one without crashing.

The send action is accepted when the native UI can still copy Markdown locally, still call `onSubmit`, and additionally deliver a server action request and webhook payload when configured. Network failure must never destroy a local annotation or block local editing.

## Idempotence And Recovery

All database migrations in `mcp/src/server/sqlite.ts` must be additive and safe to run more than once. Follow the pattern already used for `kind` and `extra` columns: additive schema changes with guarded `ALTER TABLE` calls or tolerant initialization logic. Do not require users to delete `~/.agentation/store.db`.

The native provider must treat session recovery as normal. If a stored session id no longer exists on the server, clear it, create a new session using the deterministic native URL, and continue. If the Agentation server is offline, the provider must keep local annotations, keep edit and delete working locally, and leave records marked unsynced so they can be merged later.

If webhook delivery fails, surface the failure in UI state only if the current native UX already has a place for it. Do not delete annotations or clear the review list on webhook failure. If `/sessions/:id/action` fails, keep the send result in a failure state but do not mutate the annotation list.

## Artifacts And Notes

The most important output shapes should look like this.

Expected native sync envelope sent from the app to the Agentation server:

    {
      "comment": "Increase top spacing above this button.",
      "element": "Button \"Sign In\"",
      "elementPath": "native://ios/com.example.agentationnative/auth.sign-in",
      "x": 196,
      "y": 611,
      "boundingBox": { "x": 32, "y": 586, "width": 329, "height": 50 },
      "kind": "feedback",
      "url": "agentation-native://ios/com.example.agentationnative?session=agentation-example-ios",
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
        "confidence": "instrumented",
        "agentationId": "auth.sign-in"
      }
    }

Expected area fallback envelope:

    {
      "comment": "This region needs spacing cleanup.",
      "element": "Area (196, 611)",
      "elementPath": "native://ios/com.example.agentationnative/area?x=196&y=611",
      "x": 196,
      "y": 611,
      "url": "agentation-native://ios/com.example.agentationnative?session=agentation-example-ios",
      "target": {
        "kind": "native-area",
        "platform": "ios",
        "bundleId": "com.example.agentationnative",
        "sessionName": "agentation-example-ios",
        "point": { "x": 196, "y": 611 },
        "viewport": { "width": 393, "height": 852 },
        "reason": "bridge-unavailable"
      }
    }

Expected copied or submitted Markdown excerpt:

    - App: com.example.agentationnative
    - Session: agentation-example-ios
    - Target: Button "Sign In"
    - Identifier: auth.sign-in
    - Rect: x=32 y=586 width=329 height=50
    - Comment: Increase top spacing above this button.

## Interfaces And Dependencies

At the end of this plan, the following interfaces and modules must exist.

In `native/src/provider/AgentationNativeProvider.tsx`, `AgentationNativeProviderProps` must include the current bridge config plus:

    onAnnotationAdd?: (annotation: NativeAnnotation) => void;
    onAnnotationUpdate?: (annotation: NativeAnnotation) => void;
    onAnnotationDelete?: (annotation: NativeAnnotation) => void;
    onAnnotationsClear?: (annotations: NativeAnnotation[]) => void;
    onCopy?: (markdown: string) => void;
    onSubmit?: (output: string, annotations: NativeAnnotation[]) => void;
    copyToClipboard?: boolean;
    endpoint?: string;
    sessionId?: string;
    onSessionCreated?: (sessionId: string) => void;
    webhookUrl?: string;

In `native/src/sync/client.ts`, define a minimal client that mirrors the existing web sync routes:

    export interface NativeAgentationSyncClient {
      createSession(url: string): Promise<Session>;
      getSession(sessionId: string): Promise<SessionWithAnnotations>;
      syncAnnotation(sessionId: string, annotation: Annotation): Promise<Annotation>;
      updateAnnotation(annotationId: string, data: Partial<Annotation>): Promise<Annotation>;
      deleteAnnotation(annotationId: string): Promise<void>;
      requestAction(sessionId: string, output: string): Promise<ActionResponse>;
    }

In `native/src/sync/protocol.ts`, define pure helpers for server compatibility:

    export function buildNativeSessionUrl(config: {
      platform: "ios" | "android";
      bundleId: string;
      sessionName: string;
    }): string;

    export function toServerAnnotation(
      annotation: NativeAnnotation,
      sessionUrl: string
    ): Annotation;

Those helpers must be deterministic and testable without rendering React Native components.

In `native/src/storage.ts`, add session and sync-marker helpers matching the behavior of `package/src/utils/storage.ts` closely enough for parity:

    export async function loadNativeSessionId(namespace: string): Promise<string | null>;
    export async function saveNativeSessionId(namespace: string, sessionId: string): Promise<void>;
    export async function clearNativeSessionId(namespace: string): Promise<void>;
    export async function getUnsyncedNativeAnnotations(
      namespace: string,
      sessionId?: string
    ): Promise<NativeAnnotation[]>;
    export async function saveNativeAnnotationsWithSyncMarker(
      namespace: string,
      annotations: NativeAnnotation[],
      sessionId: string
    ): Promise<void>;

In `mcp/`, stop maintaining a second incompatible annotation model. The HTTP server, store, and MCP tool layer should either import types from `@agentation/core` directly or mirror them exactly. Whichever route is chosen, the final behavior must allow `SessionWithAnnotations.annotations` to contain native annotations and must preserve the existing web behavior.

The `mcp` SQLite layer must remain backward-compatible with existing web records. If new columns are added for native data, make them nullable. If native-specific payloads are stored as JSON, preserve current indexed fields such as session id, status, and timestamp.

Do not add React Native UI test libraries just to test this feature. Prefer pure helper extraction plus the existing `vitest` pattern in `native/`. For `mcp/`, add a lightweight test setup consistent with the rest of the monorepo; `vitest` is acceptable because `bridge/` and other workspaces already use it.

## Revision Note

Initial version created on 2026-04-02 after reviewing the previous `Investigate React Native support` Codex session, the current native SDK, the existing web sync implementation, and the current Agentation HTTP and MCP server. This revision turns the agreed next step, native Agent Sync plus lifecycle parity, into a standalone implementation plan scoped as the next PR after the simulator baseline work.
