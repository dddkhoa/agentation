import type { Point, Rect } from "@agentation/core";

export interface RegisteredTarget {
  key: string;
  agentationId: string;
  rect: Rect;
  label?: string;
}

export type TargetRegistry = Map<string, RegisteredTarget>;

export function upsertRegisteredTarget(
  registry: TargetRegistry,
  target: RegisteredTarget,
): TargetRegistry {
  const next = new Map(registry);
  next.set(target.key, target);
  return next;
}

export function removeRegisteredTarget(registry: TargetRegistry, key: string): TargetRegistry {
  if (!registry.has(key)) return registry;
  const next = new Map(registry);
  next.delete(key);
  return next;
}

function area(rect: Rect): number {
  return rect.width * rect.height;
}

function contains(rect: Rect, point: Point): boolean {
  return (
    point.x >= rect.x &&
    point.x <= rect.x + rect.width &&
    point.y >= rect.y &&
    point.y <= rect.y + rect.height
  );
}

export function findRegisteredTargetAtPoint(
  registry: TargetRegistry,
  point: Point,
): RegisteredTarget | null {
  return [...registry.values()]
    .filter((target) => contains(target.rect, point))
    .sort((left, right) => area(left.rect) - area(right.rect))[0] ?? null;
}
