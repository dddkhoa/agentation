import { describe, expect, it } from "vitest";
import type { NativeAnnotation } from "@agentation/core";
import { getMissingServerAnnotations, mergeServerAnnotations } from "./merge";

function buildAnnotation(id: string, timestamp: number, comment: string): NativeAnnotation {
  return {
    id,
    x: 196.5,
    y: 611,
    comment,
    element: 'Button "Sign In"',
    elementPath: "native://ios/com.agentation.nativeexample/auth.sign-in",
    timestamp,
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
  };
}

describe("native sync merge helpers", () => {
  it("returns local annotations that are missing on the server", () => {
    const localAnnotations = [buildAnnotation("local-1", 1, "Local"), buildAnnotation("shared", 2, "Shared")];
    const serverAnnotations = [buildAnnotation("shared", 2, "Shared")];

    expect(getMissingServerAnnotations(localAnnotations, serverAnnotations)).toEqual([
      localAnnotations[0],
    ]);
  });

  it("merges and sorts server and synced annotations", () => {
    const serverAnnotations = [buildAnnotation("server-1", 2, "Server")];
    const syncedAnnotations = [buildAnnotation("local-1", 1, "Local")];

    expect(mergeServerAnnotations(serverAnnotations, syncedAnnotations).map((annotation) => annotation.id)).toEqual([
      "local-1",
      "server-1",
    ]);
  });
});
