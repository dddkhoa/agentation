import type { AnyAnnotation, NativeAnnotation, NativeAnnotationSummary } from "@agentation/core";

export interface NativeSessionIdentity {
  platform: "ios" | "android";
  bundleId: string;
  sessionName: string;
}

function buildNativeTargetLabel(annotation: NativeAnnotation): string {
  if (annotation.target.kind === "native") {
    if (annotation.target.label) {
      return `${annotation.target.type} "${annotation.target.label}"`;
    }

    if (annotation.target.identifier) {
      return `${annotation.target.type} (${annotation.target.identifier})`;
    }

    return annotation.target.type;
  }

  return `Area (${Math.round(annotation.target.point.x)}, ${Math.round(annotation.target.point.y)})`;
}

function buildNativeTargetPath(annotation: NativeAnnotation): string {
  if (annotation.target.kind === "native") {
    const stableTarget =
      annotation.target.agentationId ??
      annotation.target.identifier ??
      `@${annotation.target.ref}`;

    return `native://${annotation.target.platform}/${annotation.target.bundleId}/${encodeURIComponent(stableTarget)}`;
  }

  return `native://${annotation.target.platform}/${annotation.target.bundleId}/area?x=${Math.round(annotation.target.point.x)}&y=${Math.round(annotation.target.point.y)}`;
}

function summarizeNativeAnnotation(annotation: NativeAnnotation): NativeAnnotationSummary {
  if (annotation.target.kind === "native") {
    return {
      x: annotation.target.rect.x + annotation.target.rect.width / 2,
      y: annotation.target.rect.y + annotation.target.rect.height / 2,
      element: buildNativeTargetLabel(annotation),
      elementPath: buildNativeTargetPath(annotation),
      boundingBox: annotation.target.rect,
    };
  }

  return {
    x: annotation.target.point.x,
    y: annotation.target.point.y,
    element: buildNativeTargetLabel(annotation),
    elementPath: buildNativeTargetPath(annotation),
  };
}

export function buildNativeSessionUrl(config: NativeSessionIdentity): string {
  return `agentation-native://${config.platform}/${encodeURIComponent(config.bundleId)}?session=${encodeURIComponent(config.sessionName)}`;
}

export function normalizeNativeAnnotation(annotation: NativeAnnotation): NativeAnnotation {
  const summary = summarizeNativeAnnotation(annotation);

  return {
    ...annotation,
    x: annotation.x ?? summary.x,
    y: annotation.y ?? summary.y,
    element: annotation.element || summary.element,
    elementPath: annotation.elementPath || summary.elementPath,
    boundingBox: annotation.boundingBox ?? summary.boundingBox,
    kind: annotation.kind ?? "feedback",
  };
}

export function toServerAnnotation(
  annotation: NativeAnnotation,
  sessionUrl: string,
): NativeAnnotation {
  const normalized = normalizeNativeAnnotation(annotation);

  return {
    ...normalized,
    url: normalized.url ?? sessionUrl,
  };
}

export function isNativeAnnotation(annotation: AnyAnnotation): annotation is NativeAnnotation {
  return "target" in annotation && Boolean(annotation.target) && annotation.target.kind !== "web";
}

export function extractNativeAnnotations(annotations: AnyAnnotation[]): NativeAnnotation[] {
  return annotations.filter(isNativeAnnotation).map(normalizeNativeAnnotation);
}
