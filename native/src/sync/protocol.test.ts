import { describe, expect, it } from "vitest";
import type { AnyAnnotation, NativeAnnotation } from "@agentation/core";
import {
  buildNativeSessionUrl,
  extractNativeAnnotations,
  normalizeNativeAnnotation,
  toServerAnnotation,
} from "./protocol";

const nativeTargetAnnotation = {
  id: "native-1",
  comment: "Increase the tap target size",
  timestamp: 1,
  target: {
    kind: "native",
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
} as NativeAnnotation;

describe("native sync protocol", () => {
  it("builds a stable native session URL", () => {
    expect(
      buildNativeSessionUrl({
        platform: "ios",
        bundleId: "com.agentation.nativeexample",
        sessionName: "agentation-example-ios",
      }),
    ).toBe(
      "agentation-native://ios/com.agentation.nativeexample?session=agentation-example-ios",
    );
  });

  it("normalizes native annotations into the shared server shape", () => {
    const normalized = normalizeNativeAnnotation(nativeTargetAnnotation);

    expect(normalized.x).toBe(196.5);
    expect(normalized.y).toBe(611);
    expect(normalized.element).toBe('Button "Sign In"');
    expect(normalized.elementPath).toBe("native://ios/com.agentation.nativeexample/auth.sign-in");
    expect(normalized.boundingBox).toEqual({ x: 32, y: 586, width: 329, height: 50 });
  });

  it("adds the session URL when preparing a server annotation", () => {
    const sessionUrl = buildNativeSessionUrl({
      platform: "ios",
      bundleId: "com.agentation.nativeexample",
      sessionName: "agentation-example-ios",
    });

    expect(toServerAnnotation(nativeTargetAnnotation, sessionUrl).url).toBe(sessionUrl);
  });

  it("filters mixed annotation lists down to normalized native annotations", () => {
    const mixedAnnotations = [
      nativeTargetAnnotation,
      {
        id: "web-1",
        x: 10,
        y: 20,
        comment: "Web only",
        element: "div.card",
        elementPath: "body > div.card",
        timestamp: 2,
        target: {
          kind: "web" as const,
          element: "div.card",
          elementPath: "body > div.card",
        },
      },
    ] as AnyAnnotation[];

    const nativeAnnotations = extractNativeAnnotations(mixedAnnotations);

    expect(nativeAnnotations).toHaveLength(1);
    expect(nativeAnnotations[0]?.element).toBe('Button "Sign In"');
  });
});
