# Agentation Native

React Native and Expo support for this fork of Agentation.

## What It Includes

- Embedded in-app toolbar for iOS Simulator development builds
- Localhost bridge that resolves touches through `agent-device`
- Area fallback annotations when the bridge is unavailable
- Optional instrumentation via `AgentationTarget` / `useAgentationTarget`
- Markdown output tailored for AI coding workflows

## Current Scope

- Expo-managed development builds
- iOS Simulator on macOS
- Example app in [`native/example`](./example)

This is not Expo Go support. The native path depends on a development build.

## Architecture

- `agentation-native` renders the toolbar and annotation UI inside the app.
- `agentation-bridge` runs on the host Mac at `http://127.0.0.1:4737`.
- The native SDK sends touch points to the bridge.
- The bridge uses `agent-device` to inspect the simulator accessibility tree and resolve the best native target.

## Local Workflow

1. Start the bridge:

   ```bash
   pnpm bridge
   ```

2. Run the example app on `iPhone 17`:

   ```bash
   pnpm native:ios
   ```

3. If Expo opens the dev client shell instead of the app screen, reopen with the launch URL printed by `expo run:ios`.

## Example Usage

```tsx
import { AgentationNativeProvider, AgentationTarget } from "agentation-native";

export function App() {
  return (
    <AgentationNativeProvider
      baseUrl="http://127.0.0.1:4737"
      sessionName="my-app-ios"
      platform="ios"
      app="My App"
      bundleId="com.example.myapp"
    >
      <AgentationTarget agentationId="auth.sign-in" label="Sign In button">
        <SignInButton />
      </AgentationTarget>
    </AgentationNativeProvider>
  );
}
```

## Notes

- Stable `testID`, `nativeID`, and accessibility labels improve bridge matching.
- Optional `agentationId` instrumentation gives more durable output than accessibility labels alone.
- `agent-device` can automate the full flow on Simulator, but iOS keyboard focus can still interfere with button taps inside modal sheets during automation.
