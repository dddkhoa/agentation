import { describe, expect, it } from "vitest";
import type { CaptureSnapshotResult } from "./agent-device-client";
import { normalizePointToSnapshot, resolveTouchTarget } from "./resolve-touch";

type SnapshotNode = CaptureSnapshotResult["nodes"][number];

function node(overrides: Partial<SnapshotNode> & Pick<SnapshotNode, "ref">): SnapshotNode {
  return {
    ref: overrides.ref,
    type: "Application",
    depth: 0,
    bundleId: "com.example.settings",
    rect: { x: 0, y: 0, width: 393, height: 852 },
    ...overrides,
  };
}

describe("normalizePointToSnapshot", () => {
  it("scales a viewport point into the snapshot frame", () => {
    expect(
      normalizePointToSnapshot(
        { x: 196.5, y: 426 },
        { width: 393, height: 852 },
        { x: 10, y: 20, width: 196.5, height: 426 },
      ),
    ).toEqual({ x: 108.25, y: 233 });
  });
});

describe("resolveTouchTarget", () => {
  it("prefers the deepest hittable containing node", () => {
    const result = resolveTouchTarget(
      [
        node({ ref: "e1" }),
        node({
          ref: "e2",
          type: "Button",
          label: "Sign In",
          identifier: "auth.sign-in",
          depth: 3,
          rect: { x: 32, y: 586, width: 329, height: 50 },
          hittable: true,
        }),
      ],
      {
        sessionName: "example",
        platform: "ios",
        bundleId: "com.example.settings",
        x: 196,
        y: 611,
        viewport: { width: 393, height: 852 },
      },
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.target.ref).toBe("e2");
    expect(result.target.confidence).toBe("exact-contained");
    expect(result.target.identifier).toBe("auth.sign-in");
  });

  it("falls back to the nearest visible node when no rect contains the touch", () => {
    const result = resolveTouchTarget(
      [
        node({ ref: "e1" }),
        node({
          ref: "e3",
          type: "Button",
          label: "Nearby",
          rect: { x: 40, y: 100, width: 80, height: 30 },
          hittable: true,
        }),
      ],
      {
        sessionName: "example",
        platform: "ios",
        bundleId: "com.example.settings",
        x: 125,
        y: 110,
        viewport: { width: 393, height: 852 },
      },
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.target.ref).toBe("e3");
    expect(result.target.confidence).toBe("nearest-visible");
  });

  it("returns unresolved when nothing is close enough", () => {
    const result = resolveTouchTarget(
      [
        node({ ref: "e1" }),
        node({
          ref: "e4",
          type: "Button",
          label: "Far Away",
          rect: { x: 10, y: 10, width: 40, height: 20 },
          hittable: true,
        }),
      ],
      {
        sessionName: "example",
        platform: "ios",
        bundleId: "com.example.settings",
        x: 390,
        y: 840,
        viewport: { width: 393, height: 852 },
      },
    );

    expect(result).toEqual({
      ok: false,
      reason: "unresolved-target",
      normalizedPoint: { x: 390, y: 840 },
    });
  });

  it("normalizes against the viewport-sized root instead of oversized offscreen content", () => {
    const result = resolveTouchTarget(
      [
        node({ ref: "e1", rect: { x: 0, y: 0, width: 402, height: 874 } }),
        node({ ref: "e1b", depth: 2, type: "Other", rect: { x: 0, y: 0, width: 402, height: 874 } }),
        node({
          ref: "e2",
          depth: 6,
          rect: { x: -16, y: -1580, width: 434, height: 1862 },
          hittable: false,
        }),
        node({
          ref: "e3",
          type: "Button",
          label: "Apple Account",
          identifier: "com.apple.settings.primaryAppleAccount",
          depth: 8,
          rect: { x: 16, y: 168, width: 370, height: 96.33333333333331 },
          hittable: false,
        }),
      ],
      {
        sessionName: "example",
        platform: "ios",
        bundleId: "com.example.settings",
        x: 340,
        y: 220,
        viewport: { width: 402, height: 874 },
      },
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.normalizedPoint.x).toBeCloseTo(340, 6);
    expect(result.normalizedPoint.y).toBeCloseTo(220, 6);
    expect(result.target.ref).toBe("e3");
  });

  it("ignores auxiliary nodes and prefers identifier-backed contained targets", () => {
    const result = resolveTouchTarget(
      [
        node({ ref: "e1", rect: { x: 0, y: 0, width: 402, height: 874 } }),
        node({
          ref: "e5",
          depth: 4,
          label: "Vertical scroll bar, 2 pages",
          rect: { x: 0, y: 0, width: 402, height: 874 },
          hittable: true,
        }),
        node({
          ref: "e33",
          depth: 5,
          label: "Agentation",
          rect: { x: 0, y: 0, width: 402, height: 874 },
          hittable: true,
        }),
        node({
          ref: "e25",
          depth: 7,
          label: "Sign In",
          type: "Other",
          rect: { x: 38, y: 606.3333282470703, width: 326, height: 50 },
          hittable: false,
        }),
        node({
          ref: "e26",
          depth: 8,
          label: "Sign In",
          type: "Other",
          identifier: "auth.sign-in",
          rect: { x: 38, y: 606.3333282470703, width: 326, height: 50 },
          hittable: false,
        }),
      ],
      {
        sessionName: "example",
        platform: "ios",
        bundleId: "com.example.settings",
        x: 201,
        y: 631,
        viewport: { width: 402, height: 874 },
      },
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.target.ref).toBe("e26");
    expect(result.target.identifier).toBe("auth.sign-in");
  });
});
