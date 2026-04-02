import { useCallback, useContext, useEffect, useRef } from "react";
import type { LayoutChangeEvent, View } from "react-native";
import { InstrumentationRegistryContext } from "./context";

export interface UseAgentationTargetOptions {
  agentationId: string;
  label?: string;
  disabled?: boolean;
}

export function useAgentationTarget(options: UseAgentationTargetOptions) {
  const registry = useContext(InstrumentationRegistryContext);
  const ref = useRef<View>(null);

  const measure = useCallback(() => {
    if (!registry || options.disabled) return;

    requestAnimationFrame(() => {
      ref.current?.measureInWindow((x, y, width, height) => {
        if (width <= 0 || height <= 0) return;

        registry.register({
          key: options.agentationId,
          agentationId: options.agentationId,
          label: options.label,
          rect: { x, y, width, height },
        });
      });
    });
  }, [registry, options.agentationId, options.disabled, options.label]);

  useEffect(() => {
    measure();
    return () => {
      registry?.unregister(options.agentationId);
    };
  }, [measure, options.agentationId, registry]);

  const onLayout = useCallback(
    (_event: LayoutChangeEvent) => {
      measure();
    },
    [measure],
  );

  return {
    ref,
    onLayout,
    collapsable: false as const,
  };
}
