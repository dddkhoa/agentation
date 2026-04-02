import { afterEach, describe, expect, it } from "vitest";
import { mkdtempSync, rmSync } from "fs";
import { join } from "path";
import { tmpdir } from "os";
import { createSQLiteStore } from "./sqlite";

function buildNativeAnnotation() {
  return {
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
    url: "agentation-native://ios/com.agentation.nativeexample?session=agentation-example-ios",
  };
}

describe("SQLite native annotation persistence", () => {
  let tempDir = "";

  afterEach(() => {
    if (tempDir) {
      rmSync(tempDir, { recursive: true, force: true });
      tempDir = "";
    }
  });

  it("persists native target metadata across store reopen", () => {
    tempDir = mkdtempSync(join(tmpdir(), "agentation-native-sqlite-"));
    const dbPath = join(tempDir, "store.db");

    let store = createSQLiteStore(dbPath);
    const session = store.createSession(
      "agentation-native://ios/com.agentation.nativeexample?session=agentation-example-ios",
    );

    const createdAnnotation = store.addAnnotation(session.id, buildNativeAnnotation());
    expect(createdAnnotation).toMatchObject({
      comment: "Increase the tap target size",
      target: {
        kind: "native",
        agentationId: "auth.sign-in",
      },
    });

    store.close();

    store = createSQLiteStore(dbPath);
    const restoredSession = store.getSessionWithAnnotations(session.id);

    expect(restoredSession).not.toBeUndefined();
    expect(restoredSession?.annotations).toHaveLength(1);
    expect(restoredSession?.annotations[0]).toMatchObject({
      comment: "Increase the tap target size",
      element: 'Button "Sign In"',
      elementPath: "native://ios/com.agentation.nativeexample/auth.sign-in",
      boundingBox: { x: 32, y: 586, width: 329, height: 50 },
      target: {
        kind: "native",
        bundleId: "com.agentation.nativeexample",
        sessionName: "agentation-example-ios",
        ref: "e7",
        agentationId: "auth.sign-in",
      },
      url: "agentation-native://ios/com.agentation.nativeexample?session=agentation-example-ios",
    });

    store.close();
  });
});
