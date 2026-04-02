import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { NativeAnnotationTarget } from "@agentation/core";
import {
  type CaptureScreenshotResult,
  type CaptureSnapshotResult,
  createAgentDeviceBridge,
  type AgentDeviceBridge,
  type AgentDeviceBridgeSessionConfig,
} from "./agent-device-client";
import { resolveTouchTarget, type ResolveTouchRequest } from "./resolve-touch";

export interface BridgeServerOptions {
  bridge?: AgentDeviceBridge;
}

type JsonRecord = Record<string, unknown>;

function sendJson(res: ServerResponse, statusCode: number, body: object): void {
  res.statusCode = statusCode;
  res.setHeader("content-type", "application/json; charset=utf-8");
  res.end(JSON.stringify(body));
}

async function readJson(req: IncomingMessage): Promise<JsonRecord> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
  }

  const raw = Buffer.concat(chunks).toString("utf8").trim();
  if (!raw) return {};

  const value = JSON.parse(raw);
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Expected a JSON object.");
  }

  return value as JsonRecord;
}

function readString(body: JsonRecord, key: string, options: { optional?: boolean } = {}): string {
  const value = body[key];
  if (typeof value === "string" && value.trim()) {
    return value;
  }
  if (options.optional) {
    return "";
  }
  throw new Error(`Expected "${key}" to be a non-empty string.`);
}

function readNumber(body: JsonRecord, key: string): number {
  const value = body[key];
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  throw new Error(`Expected "${key}" to be a number.`);
}

function parseSessionConfig(body: JsonRecord): AgentDeviceBridgeSessionConfig {
  const runtimeValue = body.runtime;
  const runtimeRecord =
    runtimeValue && typeof runtimeValue === "object" && !Array.isArray(runtimeValue)
      ? (runtimeValue as JsonRecord)
      : undefined;
  const runtime =
    runtimeRecord
      ? {
          metroHost:
            typeof runtimeRecord.metroHost === "string" ? runtimeRecord.metroHost : undefined,
          metroPort:
            typeof runtimeRecord.metroPort === "number" ? runtimeRecord.metroPort : undefined,
          bundleUrl:
            typeof runtimeRecord.bundleUrl === "string" ? runtimeRecord.bundleUrl : undefined,
          launchUrl:
            typeof runtimeRecord.launchUrl === "string" ? runtimeRecord.launchUrl : undefined,
        }
      : undefined;

  const bundleId = readString(body, "bundleId", { optional: true }) || undefined;

  return {
    sessionName: readString(body, "sessionName"),
    platform: readString(body, "platform") as "ios",
    app: readString(body, "app", { optional: true }) || bundleId || "",
    bundleId,
    deviceName: readString(body, "deviceName", { optional: true }) || undefined,
    runtime,
    relaunch: typeof body.relaunch === "boolean" ? body.relaunch : true,
  };
}

function readResolveTouchRequest(body: JsonRecord): ResolveTouchRequest {
  return {
    sessionName: readString(body, "sessionName"),
    platform: readString(body, "platform") as "ios" | "android",
    bundleId: readString(body, "bundleId"),
    x: readNumber(body, "x"),
    y: readNumber(body, "y"),
    viewport: {
      width: readNumber(body.viewport as JsonRecord, "width"),
      height: readNumber(body.viewport as JsonRecord, "height"),
    },
  };
}

function matchTarget(snapshot: CaptureSnapshotResult, target: NativeAnnotationTarget): boolean {
  return snapshot.nodes.some((node) => {
    if (node.bundleId && node.bundleId !== target.bundleId) return false;
    if (target.identifier && node.identifier === target.identifier) return true;
    if (!node.rect) return false;

    const sameLabel = !target.label || node.label === target.label;
    const closeEnough =
      Math.abs(node.rect.x - target.rect.x) <= 6 &&
      Math.abs(node.rect.y - target.rect.y) <= 6 &&
      Math.abs(node.rect.width - target.rect.width) <= 6 &&
      Math.abs(node.rect.height - target.rect.height) <= 6;

    return sameLabel && closeEnough;
  });
}

export function createBridgeServer(options: BridgeServerOptions = {}): Server {
  const bridge = options.bridge ?? createAgentDeviceBridge();

  return createServer(async (req, res) => {
    try {
      const method = req.method ?? "GET";
      const url = new URL(req.url ?? "/", "http://127.0.0.1");

      if (method === "GET" && url.pathname === "/health") {
        sendJson(res, 200, {
          ok: true,
          service: "agentation-bridge",
          agentDevice: "ready",
        });
        return;
      }

      if (method !== "POST") {
        sendJson(res, 404, { ok: false, error: "Not found." });
        return;
      }

      const body = await readJson(req);

      if (url.pathname === "/session/open") {
        const config = parseSessionConfig(body);
        if (!config.app) {
          throw new Error('Expected "app" or "bundleId" to identify the app to open.');
        }
        await bridge.ensureSession(config);
        sendJson(res, 200, {
          ok: true,
          sessionName: config.sessionName,
          platform: config.platform,
          app: config.app,
          bundleId: config.bundleId ?? null,
        });
        return;
      }

      if (url.pathname === "/snapshot") {
        const config = parseSessionConfig(body);
        const snapshot = await bridge.captureSnapshot(config);
        sendJson(res, 200, {
          ok: true,
          snapshot,
        });
        return;
      }

      if (url.pathname === "/screenshot") {
        const config = parseSessionConfig(body);
        const outPath = readString(body, "path", { optional: true }) || undefined;
        const screenshot = await bridge.captureScreenshot(config, outPath);
        sendJson(res, 200, {
          ok: true,
          screenshot,
        });
        return;
      }

      if (url.pathname === "/resolve-touch") {
        const resolveRequest = readResolveTouchRequest(body);
        const config = parseSessionConfig(body);
        const snapshot = await bridge.captureSnapshot({
          ...config,
          sessionName: resolveRequest.sessionName,
          platform: resolveRequest.platform as "ios",
          bundleId: resolveRequest.bundleId,
          app: config.app || resolveRequest.bundleId,
        });
        const result = resolveTouchTarget(snapshot.nodes, resolveRequest);
        sendJson(
          res,
          200,
          result.ok ? { ok: true, target: result.target, normalizedPoint: result.normalizedPoint } : result,
        );
        return;
      }

      if (url.pathname === "/verify-target") {
        const config = parseSessionConfig(body);
        const target = body.target as NativeAnnotationTarget | undefined;
        if (!target || typeof target !== "object") {
          throw new Error('Expected "target" to be a native target object.');
        }

        const snapshot = await bridge.captureSnapshot({
          ...config,
          sessionName: target.sessionName,
          platform: "ios",
          bundleId: target.bundleId,
          app: config.app || target.bundleId,
        });
        sendJson(res, 200, {
          ok: true,
          matched: matchTarget(snapshot, target),
        });
        return;
      }

      sendJson(res, 404, { ok: false, error: "Not found." });
    } catch (error) {
      sendJson(res, 400, {
        ok: false,
        error: error instanceof Error ? error.message : "Unknown error.",
      });
    }
  });
}

export async function startBridgeServer(
  port = 4737,
  host = "127.0.0.1",
  options: BridgeServerOptions = {},
): Promise<{ server: Server; port: number; host: string }> {
  const server = createBridgeServer(options);

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, host, () => {
      server.off("error", reject);
      resolve();
    });
  });

  return { server, port, host };
}

export type { CaptureScreenshotResult, CaptureSnapshotResult };
