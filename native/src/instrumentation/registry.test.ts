import { describe, expect, it } from "vitest";
import {
  findRegisteredTargetAtPoint,
  removeRegisteredTarget,
  upsertRegisteredTarget,
} from "./registry";

describe("target registry", () => {
  it("prefers the smallest matching registered target", () => {
    let registry = new Map();
    registry = upsertRegisteredTarget(registry, {
      key: "outer",
      agentationId: "outer",
      rect: { x: 0, y: 0, width: 100, height: 100 },
    });
    registry = upsertRegisteredTarget(registry, {
      key: "inner",
      agentationId: "inner",
      rect: { x: 20, y: 20, width: 40, height: 40 },
    });

    expect(findRegisteredTargetAtPoint(registry, { x: 30, y: 30 })?.agentationId).toBe("inner");
  });

  it("removes targets cleanly", () => {
    let registry = new Map();
    registry = upsertRegisteredTarget(registry, {
      key: "target",
      agentationId: "target",
      rect: { x: 0, y: 0, width: 10, height: 10 },
    });
    registry = removeRegisteredTarget(registry, "target");
    expect(findRegisteredTargetAtPoint(registry, { x: 5, y: 5 })).toBeNull();
  });
});
