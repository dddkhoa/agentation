import { describe, expect, it } from "vitest";
import { formatNativeAnnotationsMarkdown } from "./markdown";

describe("formatNativeAnnotationsMarkdown", () => {
  it("formats a native target annotation", () => {
    const output = formatNativeAnnotationsMarkdown([
      {
        id: "a1",
        x: 196.5,
        y: 611,
        comment: "Increase spacing",
        element: 'Button "Sign In"',
        elementPath: "native://ios/com.agentation.nativeexample/auth.sign-in",
        timestamp: 1,
        boundingBox: { x: 32, y: 586, width: 329, height: 50 },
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
    ]);

    expect(output).toContain("Identifier: auth.sign-in");
    expect(output).toContain("Agentation ID: auth.sign-in");
    expect(output).toContain("Confidence: instrumented");
  });

  it("formats an area fallback annotation", () => {
    const output = formatNativeAnnotationsMarkdown([
      {
        id: "a2",
        x: 10,
        y: 20,
        comment: "This panel feels cramped",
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

    expect(output).toContain("Fallback: bridge-unavailable");
    expect(output).toContain("viewport=100x200");
  });
});
