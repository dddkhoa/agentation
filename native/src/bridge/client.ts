import type { NativeAnnotationTarget, Viewport } from "@agentation/core";

export interface NativeBridgeConfig {
  baseUrl: string;
  sessionName: string;
  platform: "ios" | "android";
  app: string;
  bundleId: string;
  deviceName?: string;
  relaunch?: boolean;
  runtime?: {
    metroHost?: string;
    metroPort?: number;
    bundleUrl?: string;
    launchUrl?: string;
  };
}

export interface ResolveTouchPayload {
  x: number;
  y: number;
  viewport: Viewport;
}

export interface NativeBridgeClient {
  health(): Promise<{ ok: boolean }>;
  openSession(): Promise<{ ok: boolean }>;
  resolveTouch(
    payload: ResolveTouchPayload,
  ): Promise<
    | {
        ok: true;
        target: NativeAnnotationTarget;
      }
    | {
        ok: false;
        reason: "unresolved-target";
      }
  >;
  verifyTarget(target: NativeAnnotationTarget): Promise<{ ok: boolean; matched: boolean }>;
}

async function postJson<T>(
  baseUrl: string,
  path: string,
  body: Record<string, unknown>,
): Promise<T> {
  const response = await fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
  });

  const payload = (await response.json()) as T & { ok?: boolean; error?: string };
  if (!response.ok || payload?.ok === false) {
    throw new Error(payload?.error ?? `Bridge request failed for ${path}.`);
  }

  return payload;
}

export function createNativeBridgeClient(config: NativeBridgeConfig): NativeBridgeClient {
  const sessionBody = {
    sessionName: config.sessionName,
    platform: config.platform,
    app: config.app,
    bundleId: config.bundleId,
    deviceName: config.deviceName,
    relaunch: config.relaunch ?? false,
    runtime: config.runtime,
  };

  return {
    async health() {
      const response = await fetch(`${config.baseUrl}/health`);
      return (await response.json()) as { ok: boolean };
    },
    async openSession() {
      return await postJson<{ ok: boolean }>(config.baseUrl, "/session/open", sessionBody);
    },
    async resolveTouch(payload) {
      return await postJson<
        | {
            ok: true;
            target: NativeAnnotationTarget;
          }
        | {
            ok: false;
            reason: "unresolved-target";
          }
      >(config.baseUrl, "/resolve-touch", {
        ...sessionBody,
        x: payload.x,
        y: payload.y,
        viewport: payload.viewport,
      });
    },
    async verifyTarget(target) {
      return await postJson<{ ok: boolean; matched: boolean }>(config.baseUrl, "/verify-target", {
        ...sessionBody,
        target,
      });
    },
  };
}
