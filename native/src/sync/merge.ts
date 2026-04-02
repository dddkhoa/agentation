import type { NativeAnnotation } from "@agentation/core";

export function getMissingServerAnnotations(
  localAnnotations: NativeAnnotation[],
  serverAnnotations: NativeAnnotation[],
): NativeAnnotation[] {
  const serverIds = new Set(serverAnnotations.map((annotation) => annotation.id));

  return localAnnotations.filter((annotation) => !serverIds.has(annotation.id));
}

export function mergeServerAnnotations(
  serverAnnotations: NativeAnnotation[],
  syncedAnnotations: NativeAnnotation[],
): NativeAnnotation[] {
  const merged = new Map<string, NativeAnnotation>();

  for (const annotation of serverAnnotations) {
    merged.set(annotation.id, annotation);
  }

  for (const annotation of syncedAnnotations) {
    merged.set(annotation.id, annotation);
  }

  return Array.from(merged.values()).sort((left, right) => left.timestamp - right.timestamp);
}
