import { createAgentDeviceClient } from "agent-device";

type AgentDeviceClient = ReturnType<typeof createAgentDeviceClient>;
export type CaptureSnapshotResult = Awaited<
  ReturnType<AgentDeviceClient["capture"]["snapshot"]>
>;
export type CaptureScreenshotResult = Awaited<
  ReturnType<AgentDeviceClient["capture"]["screenshot"]>
>;

export interface AgentDeviceBridgeRuntimeConfig {
  metroHost?: string;
  metroPort?: number;
  bundleUrl?: string;
  launchUrl?: string;
}

export interface AgentDeviceBridgeSessionConfig {
  sessionName: string;
  platform: "ios";
  app: string;
  bundleId?: string;
  deviceName?: string;
  runtime?: AgentDeviceBridgeRuntimeConfig;
  relaunch?: boolean;
}

export interface AgentDeviceBridge {
  ensureSession(config: AgentDeviceBridgeSessionConfig): Promise<void>;
  captureSnapshot(config: AgentDeviceBridgeSessionConfig): Promise<CaptureSnapshotResult>;
  captureScreenshot(
    config: AgentDeviceBridgeSessionConfig,
    outPath?: string,
  ): Promise<CaptureScreenshotResult>;
}

export function createAgentDeviceBridge(): AgentDeviceBridge {
  return {
    async ensureSession(config) {
      const client = createAgentDeviceClient({ session: config.sessionName });
      await client.apps.open({
        app: config.app,
        platform: config.platform,
        device: config.deviceName,
        relaunch: config.relaunch ?? false,
        runtime: config.runtime,
      });
    },
    async captureSnapshot(config) {
      const client = createAgentDeviceClient({ session: config.sessionName });
      return await client.capture.snapshot({
        session: config.sessionName,
        platform: config.platform,
      });
    },
    async captureScreenshot(config, outPath) {
      const client = createAgentDeviceClient({ session: config.sessionName });
      return await client.capture.screenshot({
        session: config.sessionName,
        path: outPath,
        overlayRefs: true,
      });
    },
  };
}
