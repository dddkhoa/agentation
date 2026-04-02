import type { PropsWithChildren } from "react";
import { View, type StyleProp, type ViewStyle } from "react-native";
import { useAgentationTarget } from "./useAgentationTarget";

export interface AgentationTargetProps extends PropsWithChildren {
  agentationId: string;
  label?: string;
  style?: StyleProp<ViewStyle>;
}

export function AgentationTarget({
  agentationId,
  label,
  style,
  children,
}: AgentationTargetProps) {
  const target = useAgentationTarget({ agentationId, label });

  return (
    <View
      ref={target.ref}
      onLayout={target.onLayout}
      collapsable={target.collapsable}
      style={style}
    >
      {children}
    </View>
  );
}
