import type { NativeAnnotationTarget, Point, Rect, Viewport } from "@agentation/core";
import type { CaptureSnapshotResult } from "./agent-device-client";

type SnapshotNode = CaptureSnapshotResult["nodes"][number];

export interface ResolveTouchRequest {
  sessionName: string;
  platform: "ios" | "android";
  bundleId: string;
  x: number;
  y: number;
  viewport: Viewport;
}

export interface ResolveTouchSuccess {
  ok: true;
  target: NativeAnnotationTarget;
  normalizedPoint: Point;
}

export interface ResolveTouchFailure {
  ok: false;
  reason: "unresolved-target";
  normalizedPoint: Point;
}

export type ResolveTouchResult = ResolveTouchSuccess | ResolveTouchFailure;

type CandidateNode = SnapshotNode & { rect: Rect };

function hasRect(node: SnapshotNode): node is CandidateNode {
  return Boolean(
    node.rect &&
      Number.isFinite(node.rect.x) &&
      Number.isFinite(node.rect.y) &&
      Number.isFinite(node.rect.width) &&
      Number.isFinite(node.rect.height) &&
      node.rect.width > 0 &&
      node.rect.height > 0,
  );
}

function rectContains(rect: Rect, point: Point): boolean {
  return (
    point.x >= rect.x &&
    point.x <= rect.x + rect.width &&
    point.y >= rect.y &&
    point.y <= rect.y + rect.height
  );
}

function rectArea(rect: Rect): number {
  return rect.width * rect.height;
}

function distanceToRect(rect: Rect, point: Point): number {
  const dx =
    point.x < rect.x ? rect.x - point.x : point.x > rect.x + rect.width ? point.x - (rect.x + rect.width) : 0;
  const dy =
    point.y < rect.y ? rect.y - point.y : point.y > rect.y + rect.height ? point.y - (rect.y + rect.height) : 0;
  return Math.hypot(dx, dy);
}

function compareCandidates(left: CandidateNode, right: CandidateNode): number {
  const identifierDelta = Number(Boolean(right.identifier)) - Number(Boolean(left.identifier));
  if (identifierDelta !== 0) return identifierDelta;

  const hittableDelta = Number(right.hittable !== false) - Number(left.hittable !== false);
  if (hittableDelta !== 0) return hittableDelta;

  const depthDelta = (right.depth ?? 0) - (left.depth ?? 0);
  if (depthDelta !== 0) return depthDelta;

  const areaDelta = rectArea(left.rect) - rectArea(right.rect);
  if (areaDelta !== 0) return areaDelta;

  return left.ref.localeCompare(right.ref);
}

function isFrameLikeNode(node: CandidateNode, frame: Rect): boolean {
  const sameFrame =
    Math.abs(node.rect.x - frame.x) <= 1 &&
    Math.abs(node.rect.y - frame.y) <= 1 &&
    Math.abs(node.rect.width - frame.width) <= 1 &&
    Math.abs(node.rect.height - frame.height) <= 1;

  if (!sameFrame) return false;
  if (node.type === "Application" || node.type === "Window") {
    return true;
  }

  if (sameFrame && node.label === "Agentation") {
    return true;
  }

  return (
    (node.type === "Other" || node.type === "CollectionView") &&
    !node.identifier &&
    !node.label
  );
}

function isViewportLikeNode(node: CandidateNode, viewport: Viewport): boolean {
  const widthRatio = node.rect.width / viewport.width;
  const heightRatio = node.rect.height / viewport.height;

  return (
    node.rect.x >= -1 &&
    node.rect.y >= -1 &&
    widthRatio >= 0.9 &&
    widthRatio <= 1.1 &&
    heightRatio >= 0.9 &&
    heightRatio <= 1.1
  );
}

function isAuxiliaryNode(node: CandidateNode): boolean {
  const label = node.label?.toLowerCase() ?? "";

  if (label.includes("scroll bar")) {
    return true;
  }

  return label === "agentation capture overlay";
}

function pickSnapshotFrame(nodes: CandidateNode[], bundleId: string, viewport: Viewport): Rect {
  const appNodes = nodes.filter((node) => node.bundleId === bundleId);
  const pool = appNodes.length > 0 ? appNodes : nodes;
  const viewportLike = pool
    .filter((node) => isViewportLikeNode(node, viewport))
    .sort((left, right) => {
      const depthDelta = (left.depth ?? Number.MAX_SAFE_INTEGER) - (right.depth ?? Number.MAX_SAFE_INTEGER);
      if (depthDelta !== 0) return depthDelta;

      const widthDelta = Math.abs(left.rect.width - viewport.width) - Math.abs(right.rect.width - viewport.width);
      if (widthDelta !== 0) return widthDelta;

      return Math.abs(left.rect.height - viewport.height) - Math.abs(right.rect.height - viewport.height);
    })[0];

  if (viewportLike) {
    return viewportLike.rect;
  }

  const largest = [...pool].sort((left, right) => {
    const areaDelta = rectArea(right.rect) - rectArea(left.rect);
    if (areaDelta !== 0) return areaDelta;
    return (left.depth ?? Number.MAX_SAFE_INTEGER) - (right.depth ?? Number.MAX_SAFE_INTEGER);
  })[0];

  return (
    largest?.rect ?? {
      x: 0,
      y: 0,
      width: viewport.width,
      height: viewport.height,
    }
  );
}

export function normalizePointToSnapshot(
  point: Point,
  viewport: Viewport,
  frame: Rect,
): Point {
  if (viewport.width <= 0 || viewport.height <= 0) {
    return point;
  }

  return {
    x: frame.x + (point.x / viewport.width) * frame.width,
    y: frame.y + (point.y / viewport.height) * frame.height,
  };
}

function toNativeTarget(
  request: ResolveTouchRequest,
  node: CandidateNode,
  confidence: NativeAnnotationTarget["confidence"],
): NativeAnnotationTarget {
  return {
    kind: "native",
    platform: request.platform,
    bundleId: request.bundleId,
    sessionName: request.sessionName,
    surface: "app",
    ref: node.ref,
    type: node.type ?? node.role ?? "Unknown",
    label: node.label,
    identifier: node.identifier,
    rect: node.rect,
    hittable: node.hittable !== false,
    confidence,
  };
}

export function resolveTouchTarget(
  nodes: SnapshotNode[],
  request: ResolveTouchRequest,
): ResolveTouchResult {
  const candidateNodes = nodes.filter(hasRect);
  const frame = pickSnapshotFrame(candidateNodes, request.bundleId, request.viewport);
  const normalizedPoint = normalizePointToSnapshot(
    { x: request.x, y: request.y },
    request.viewport,
    frame,
  );
  const appNodes = candidateNodes.filter((node) => !node.bundleId || node.bundleId === request.bundleId);
  const scopedNodes = appNodes.length > 0 ? appNodes : candidateNodes;
  const meaningfulNodes = scopedNodes.filter(
    (node) => !isFrameLikeNode(node, frame) && !isAuxiliaryNode(node),
  );
  const pool = meaningfulNodes.length > 0 ? meaningfulNodes : scopedNodes;

  const containing = pool.filter((node) => rectContains(node.rect, normalizedPoint)).sort(compareCandidates);
  const exact = containing.find((node) => node.hittable !== false);
  if (exact) {
    return {
      ok: true,
      target: toNativeTarget(request, exact, "exact-contained"),
      normalizedPoint,
    };
  }

  const contained = containing[0];
  if (contained) {
    return {
      ok: true,
      target: toNativeTarget(request, contained, "contained"),
      normalizedPoint,
    };
  }

  const nearest = [...pool]
    .map((node) => ({ node, distance: distanceToRect(node.rect, normalizedPoint) }))
    .sort((left, right) => {
      const distanceDelta = left.distance - right.distance;
      if (distanceDelta !== 0) return distanceDelta;
      return compareCandidates(left.node, right.node);
    })[0];

  const threshold = Math.max(44, Math.min(frame.width || request.viewport.width, frame.height || request.viewport.height) * 0.08);
  if (nearest && nearest.distance <= threshold) {
    return {
      ok: true,
      target: toNativeTarget(request, nearest.node, "nearest-visible"),
      normalizedPoint,
    };
  }

  return {
    ok: false,
    reason: "unresolved-target",
    normalizedPoint,
  };
}
