import { afterEach, describe, expect, it } from "vitest";
import type { AgentDeviceBridge } from "./agent-device-client";
import { startBridgeServer } from "./server";

let servers: Array<{ close: () => Promise<void> }> = [];

afterEach(async () => {
  await Promise.all(servers.map((entry) => entry.close()));
  servers = [];
});

function createMockBridge(): AgentDeviceBridge {
  return {
    async ensureSession() {
      return;
    },
    async captureSnapshot() {
      return {
        nodes: [
          {
            ref: "e1",
            type: "Application",
            bundleId: "com.example.settings",
            rect: { x: 0, y: 0, width: 393, height: 852 },
            depth: 0,
          },
          {
            ref: "e2",
            type: "Button",
            label: "Sign In",
            identifier: "auth.sign-in",
            bundleId: "com.example.settings",
            rect: { x: 32, y: 586, width: 329, height: 50 },
            depth: 2,
            hittable: true,
          },
        ],
        truncated: false,
        appBundleId: "com.example.settings",
        identifiers: {
          session: "example",
          appBundleId: "com.example.settings",
          appId: "com.example.settings",
        },
      };
    },
    async captureScreenshot() {
      return {
        path: "/tmp/mock.png",
        identifiers: {
          session: "example",
        },
      };
    },
  };
}

describe("createBridgeServer", () => {
  it("responds to health and resolve-touch", async () => {
    const started = await startBridgeServer(0, "127.0.0.1", { bridge: createMockBridge() });
    const address = started.server.address();
    if (!address || typeof address === "string") {
      throw new Error("Expected an address.");
    }
    servers.push({
      close: () =>
        new Promise<void>((resolve, reject) => {
          started.server.close((error) => {
            if (error) reject(error);
            else resolve();
          });
        }),
    });

    const health = await fetch(`http://127.0.0.1:${address.port}/health`);
    expect(await health.json()).toEqual({
      ok: true,
      service: "agentation-bridge",
      agentDevice: "ready",
    });

    const resolveResponse = await fetch(`http://127.0.0.1:${address.port}/resolve-touch`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        sessionName: "example",
        platform: "ios",
        app: "Settings",
        bundleId: "com.example.settings",
        x: 196,
        y: 611,
        viewport: { width: 393, height: 852 },
      }),
    });
    const payload = await resolveResponse.json();

    expect(payload.ok).toBe(true);
    expect(payload.target).toMatchObject({
      ref: "e2",
      label: "Sign In",
      identifier: "auth.sign-in",
      confidence: "exact-contained",
    });
  });

  it("verifies a stored native target by identifier", async () => {
    const started = await startBridgeServer(0, "127.0.0.1", { bridge: createMockBridge() });
    const address = started.server.address();
    if (!address || typeof address === "string") {
      throw new Error("Expected an address.");
    }
    servers.push({
      close: () =>
        new Promise<void>((resolve, reject) => {
          started.server.close((error) => {
            if (error) reject(error);
            else resolve();
          });
        }),
    });

    const verifyResponse = await fetch(`http://127.0.0.1:${address.port}/verify-target`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        sessionName: "example",
        platform: "ios",
        app: "Settings",
        bundleId: "com.example.settings",
        target: {
          kind: "native",
          platform: "ios",
          bundleId: "com.example.settings",
          sessionName: "example",
          surface: "app",
          ref: "e2",
          type: "Button",
          label: "Sign In",
          identifier: "auth.sign-in",
          rect: { x: 32, y: 586, width: 329, height: 50 },
          hittable: true,
          confidence: "exact-contained",
        },
      }),
    });

    expect(await verifyResponse.json()).toEqual({
      ok: true,
      matched: true,
    });
  });
});
