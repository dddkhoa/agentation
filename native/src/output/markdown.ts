import type { NativeAnnotation } from "@agentation/core";

function formatRect(rect: { x: number; y: number; width: number; height: number }): string {
  return `x=${Math.round(rect.x)} y=${Math.round(rect.y)} width=${Math.round(rect.width)} height=${Math.round(rect.height)}`;
}

export function formatNativeAnnotationsMarkdown(annotations: NativeAnnotation[]): string {
  if (annotations.length === 0) {
    return "No native annotations recorded.";
  }

  return annotations
    .map((annotation, index) => {
      const lines = [`## Annotation ${index + 1}`, `- Comment: ${annotation.comment}`];

      if (annotation.target.kind === "native") {
        lines.push(`- Platform: ${annotation.target.platform}`);
        lines.push(`- Bundle: ${annotation.target.bundleId}`);
        lines.push(`- Session: ${annotation.target.sessionName}`);
        lines.push(
          `- Target: ${annotation.target.type}${annotation.target.label ? ` "${annotation.target.label}"` : ""}`,
        );
        if (annotation.target.identifier) {
          lines.push(`- Identifier: ${annotation.target.identifier}`);
        }
        if (annotation.target.agentationId) {
          lines.push(`- Agentation ID: ${annotation.target.agentationId}`);
        }
        lines.push(`- Ref: @${annotation.target.ref}`);
        lines.push(`- Rect: ${formatRect(annotation.target.rect)}`);
        lines.push(`- Confidence: ${annotation.target.confidence}`);
      } else {
        lines.push(`- Platform: ${annotation.target.platform}`);
        lines.push(`- Bundle: ${annotation.target.bundleId}`);
        lines.push(`- Session: ${annotation.target.sessionName}`);
        lines.push(
          `- Area: x=${Math.round(annotation.target.point.x)} y=${Math.round(annotation.target.point.y)} viewport=${annotation.target.viewport.width}x${annotation.target.viewport.height}`,
        );
        lines.push(`- Fallback: ${annotation.target.reason}`);
      }

      return lines.join("\n");
    })
    .join("\n\n");
}
