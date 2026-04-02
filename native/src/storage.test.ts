import { beforeEach, describe, expect, it, vi } from "vitest";

const { storage, getItem, setItem, removeItem } = vi.hoisted(() => {
  const items = new Map<string, string>();

  return {
    storage: items,
    getItem: vi.fn(async (key: string) => items.get(key) ?? null),
    setItem: vi.fn(async (key: string, value: string) => {
      items.set(key, value);
    }),
    removeItem: vi.fn(async (key: string) => {
      items.delete(key);
    }),
  };
});

vi.mock("@react-native-async-storage/async-storage", () => ({
  default: {
    getItem,
    setItem,
    removeItem,
  },
}));

import {
  clearNativeSessionId,
  getUnsyncedNativeAnnotations,
  loadNativeAnnotations,
  loadNativeSessionId,
  saveNativeAnnotations,
  saveNativeSessionId,
} from "./storage";

describe("native storage", () => {
  beforeEach(() => {
    storage.clear();
    getItem.mockClear();
    setItem.mockClear();
    removeItem.mockClear();
  });

  it("persists and reloads native annotations", async () => {
    const annotations = [
      {
        id: "native-1",
        x: 196.5,
        y: 611,
        comment: "Increase the tap target size",
        element: 'Button "Sign In"',
        elementPath: "native://ios/com.agentation.nativeexample/auth.sign-in",
        timestamp: 1,
        boundingBox: { x: 32, y: 586, width: 329, height: 50 },
        target: {
          kind: "native" as const,
          platform: "ios" as const,
          bundleId: "com.agentation.nativeexample",
          sessionName: "agentation-example-ios",
          surface: "app" as const,
          ref: "e7",
          type: "Button",
          label: "Sign In",
          identifier: "auth.sign-in",
          rect: { x: 32, y: 586, width: 329, height: 50 },
          hittable: true,
          confidence: "instrumented" as const,
          agentationId: "auth.sign-in",
        },
      },
    ];

    await saveNativeAnnotations("example", annotations);

    await expect(loadNativeAnnotations("example")).resolves.toEqual(annotations);
  });

  it("tracks session IDs and unsynced annotations separately", async () => {
    await saveNativeSessionId("example", "session-1");
    await expect(loadNativeSessionId("example")).resolves.toBe("session-1");

    await saveNativeAnnotations("example", [
      {
        id: "synced",
        x: 196.5,
        y: 611,
        comment: "Synced",
        element: 'Button "Sign In"',
        elementPath: "native://ios/com.agentation.nativeexample/auth.sign-in",
        timestamp: 1,
        boundingBox: { x: 32, y: 586, width: 329, height: 50 },
        _syncedTo: "session-1",
        target: {
          kind: "native",
          platform: "ios",
          bundleId: "com.agentation.nativeexample",
          sessionName: "agentation-example-ios",
          surface: "app",
          ref: "e7",
          type: "Button",
          label: "Sign In",
          identifier: "auth.sign-in",
          rect: { x: 32, y: 586, width: 329, height: 50 },
          hittable: true,
          confidence: "instrumented",
          agentationId: "auth.sign-in",
        },
      },
      {
        id: "local",
        x: 10,
        y: 20,
        comment: "Local only",
        element: "Area (10, 20)",
        elementPath: "native://ios/com.agentation.nativeexample/area?x=10&y=20",
        timestamp: 2,
        target: {
          kind: "native-area",
          platform: "ios",
          bundleId: "com.agentation.nativeexample",
          sessionName: "agentation-example-ios",
          point: { x: 10, y: 20 },
          viewport: { width: 100, height: 200 },
          reason: "bridge-unavailable",
        },
      },
    ]);

    await expect(getUnsyncedNativeAnnotations("example", "session-1")).resolves.toEqual([
      expect.objectContaining({ id: "local" }),
    ]);

    await clearNativeSessionId("example");
    await expect(loadNativeSessionId("example")).resolves.toBeNull();
  });
});
