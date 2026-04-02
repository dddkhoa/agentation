export { AgentationNative, AgentationNativeProvider } from "./provider/AgentationNativeProvider";
export { AgentationTarget } from "./instrumentation/AgentationTarget";
export { useAgentationTarget } from "./instrumentation/useAgentationTarget";
export { createNativeBridgeClient } from "./bridge/client";
export { formatNativeAnnotationsMarkdown } from "./output/markdown";
export type {
  AnnotationTarget,
  AnyAnnotation,
  NativeAnnotation,
  NativeAnnotationTarget,
} from "@agentation/core";
