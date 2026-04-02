#!/usr/bin/env node
import { startBridgeServer } from "./server";

const port = Number.parseInt(process.env.AGENTATION_BRIDGE_PORT ?? "4737", 10);
const host = process.env.AGENTATION_BRIDGE_HOST ?? "127.0.0.1";

startBridgeServer(port, host)
  .then(() => {
    console.log(`agentation-bridge listening on http://${host}:${port}`);
  })
  .catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
