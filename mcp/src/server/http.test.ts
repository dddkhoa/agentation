process.env.AGENTATION_STORE = "memory";

import { afterEach, describe, expect, it } from "vitest";
import { once } from "events";
import type { Server } from "http";
import type { AddressInfo } from "net";
import { startHttpServer } from "./http";
import { clearAll } from "./store";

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

async function startServer(): Promise<{ server: Server; baseUrl: string }> {
  const server = startHttpServer(0);
  if (!server.listening) {
    await once(server, "listening");
  }

  const address = server.address();
  if (!address || typeof address === "string") {
    throw new Error("Expected an AddressInfo from the test HTTP server.");
  }

  return {
    server,
    baseUrl: `http://127.0.0.1:${(address as AddressInfo).port}`,
  };
}

async function closeServer(server: Server | null): Promise<void> {
  if (!server || !server.listening) {
    return;
  }

  await new Promise<void>((resolve, reject) => {
    server.close((error) => {
      if (error) {
        reject(error);
        return;
      }

      resolve();
    });
  });
}

describe("native HTTP annotation flow", () => {
  let server: Server | null = null;

  afterEach(async () => {
    await closeServer(server);
    server = null;
    clearAll();
  });

  it("round-trips native annotations through create, update, action, and delete", async () => {
    const started = await startServer();
    server = started.server;

    const sessionResponse = await fetch(`${started.baseUrl}/sessions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        url: "agentation-native://ios/com.agentation.nativeexample?session=agentation-example-ios",
      }),
    });
    expect(sessionResponse.ok).toBe(true);
    const session = await sessionResponse.json();

    const createAnnotationResponse = await fetch(
      `${started.baseUrl}/sessions/${session.id}/annotations`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(buildNativeAnnotation()),
      },
    );
    expect(createAnnotationResponse.ok).toBe(true);
    const createdAnnotation = await createAnnotationResponse.json();

    expect(createdAnnotation.id).toBeTypeOf("string");
    expect(createdAnnotation.id).not.toBe("");
    expect(createdAnnotation.target).toMatchObject({
      kind: "native",
      identifier: "auth.sign-in",
      agentationId: "auth.sign-in",
    });
    expect(createdAnnotation.boundingBox).toEqual({ x: 32, y: 586, width: 329, height: 50 });

    const pendingResponse = await fetch(`${started.baseUrl}/pending`);
    expect(pendingResponse.ok).toBe(true);
    const pendingPayload = await pendingResponse.json();

    expect(pendingPayload.count).toBe(1);
    expect(pendingPayload.annotations).toHaveLength(1);
    expect(pendingPayload.annotations[0]?.target).toMatchObject({
      kind: "native",
      label: "Sign In",
    });

    const updateResponse = await fetch(`${started.baseUrl}/annotations/${createdAnnotation.id}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        comment: "Increase the hit area and spacing",
      }),
    });
    expect(updateResponse.ok).toBe(true);
    const updatedAnnotation = await updateResponse.json();

    expect(updatedAnnotation.comment).toBe("Increase the hit area and spacing");

    const sessionDetailResponse = await fetch(`${started.baseUrl}/sessions/${session.id}`);
    expect(sessionDetailResponse.ok).toBe(true);
    const sessionDetail = await sessionDetailResponse.json();

    expect(sessionDetail.annotations).toHaveLength(1);
    expect(sessionDetail.annotations[0]).toMatchObject({
      id: createdAnnotation.id,
      comment: "Increase the hit area and spacing",
      target: {
        kind: "native",
        ref: "e7",
      },
    });

    const actionResponse = await fetch(`${started.baseUrl}/sessions/${session.id}/action`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        output: "## Annotation 1\n- Comment: Increase the hit area and spacing",
      }),
    });
    expect(actionResponse.ok).toBe(true);
    const actionResult = await actionResponse.json();

    expect(actionResult).toMatchObject({
      success: true,
      annotationCount: 1,
    });

    const deleteResponse = await fetch(`${started.baseUrl}/annotations/${createdAnnotation.id}`, {
      method: "DELETE",
    });
    expect(deleteResponse.ok).toBe(true);
    expect(await deleteResponse.json()).toEqual({
      deleted: true,
      annotationId: createdAnnotation.id,
    });

    const afterDeleteResponse = await fetch(`${started.baseUrl}/pending`);
    expect(afterDeleteResponse.ok).toBe(true);
    expect(await afterDeleteResponse.json()).toEqual({
      count: 0,
      annotations: [],
    });
  });
});
