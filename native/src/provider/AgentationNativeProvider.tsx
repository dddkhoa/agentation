import { startTransition, useCallback, useEffect, useState } from "react";
import type { NativeAnnotation, NativeAnnotationTarget, Point } from "@agentation/core";
import * as Clipboard from "expo-clipboard";
import { useWindowDimensions, View } from "react-native";
import { createNativeBridgeClient, type NativeBridgeConfig } from "../bridge/client";
import { InstrumentationRegistryContext } from "../instrumentation/context";
import {
  findRegisteredTargetAtPoint,
  removeRegisteredTarget,
  upsertRegisteredTarget,
  type RegisteredTarget,
  type TargetRegistry,
} from "../instrumentation/registry";
import { AgentationOverlay, type PendingAnnotationState } from "../overlay/AgentationOverlay";
import { formatNativeAnnotationsMarkdown } from "../output/markdown";
import { loadNativeAnnotations, saveNativeAnnotations } from "../storage";

export interface AgentationNativeProviderProps extends NativeBridgeConfig {
  children: React.ReactNode;
  storageNamespace?: string;
}

function createId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function AgentationNativeProvider({
  children,
  storageNamespace,
  ...bridgeConfig
}: AgentationNativeProviderProps) {
  const viewport = useWindowDimensions();
  const [annotationMode, setAnnotationMode] = useState(false);
  const [reviewVisible, setReviewVisible] = useState(false);
  const [annotations, setAnnotations] = useState<NativeAnnotation[]>([]);
  const [pending, setPending] = useState<PendingAnnotationState | null>(null);
  const [bridgeStatus, setBridgeStatus] = useState<"unknown" | "online" | "offline">("unknown");
  const [verificationState, setVerificationState] = useState<Record<string, "idle" | "verified" | "changed">>({});
  const [registry, setRegistry] = useState<TargetRegistry>(new Map());

  const namespace = storageNamespace ?? bridgeConfig.bundleId;
  const bridge = useState(() => createNativeBridgeClient(bridgeConfig))[0];

  useEffect(() => {
    loadNativeAnnotations(namespace).then(setAnnotations).catch(() => setAnnotations([]));
  }, [namespace]);

  useEffect(() => {
    saveNativeAnnotations(namespace, annotations).catch(() => undefined);
  }, [annotations, namespace]);

  useEffect(() => {
    bridge
      .health()
      .then((response) => {
        setBridgeStatus(response.ok ? "online" : "offline");
      })
      .catch(() => setBridgeStatus("offline"));
  }, [bridge]);

  const registerTarget = useCallback((target: RegisteredTarget) => {
    setRegistry((current) => upsertRegisteredTarget(current, target));
  }, []);

  const unregisterTarget = useCallback((key: string) => {
    setRegistry((current) => removeRegisteredTarget(current, key));
  }, []);

  const preparePending = useCallback(
    async (point: Point) => {
      const localTarget = findRegisteredTargetAtPoint(registry, point);

      try {
        await bridge.openSession();
        const resolved = await bridge.resolveTouch({
          x: point.x,
          y: point.y,
          viewport: {
            width: viewport.width,
            height: viewport.height,
          },
        });
        setBridgeStatus("online");

        if (resolved.ok) {
          const target =
            localTarget !== null
              ? {
                  ...resolved.target,
                  agentationId: localTarget.agentationId,
                  confidence: "instrumented" as const,
                }
              : resolved.target;

          setPending({
            point,
            comment: "",
            target,
          });
          return;
        }

        setPending({
          point,
          comment: "",
          bridgeMessage:
            "Bridge could not resolve a matching native element. Falling back to an area annotation.",
          target: {
            kind: "native-area",
            platform: bridgeConfig.platform,
            bundleId: bridgeConfig.bundleId,
            sessionName: bridgeConfig.sessionName,
            point,
            viewport: {
              width: viewport.width,
              height: viewport.height,
            },
            reason: "unresolved-target",
          },
        });
      } catch {
        setBridgeStatus("offline");
        setPending({
          point,
          comment: "",
          bridgeMessage:
            "Bridge is unavailable. Saving this annotation as a screen area fallback.",
          target: {
            kind: "native-area",
            platform: bridgeConfig.platform,
            bundleId: bridgeConfig.bundleId,
            sessionName: bridgeConfig.sessionName,
            point,
            viewport: {
              width: viewport.width,
              height: viewport.height,
            },
            reason: "bridge-unavailable",
          },
        });
      }
    },
    [
      bridge,
      bridgeConfig.bundleId,
      bridgeConfig.platform,
      bridgeConfig.sessionName,
      registry,
      viewport.height,
      viewport.width,
    ],
  );

  const savePending = useCallback(() => {
    if (!pending || !pending.comment.trim()) return;

    const annotation: NativeAnnotation = {
      id: createId(),
      timestamp: Date.now(),
      comment: pending.comment.trim(),
      target: pending.target,
      createdAt: new Date().toISOString(),
    };

    startTransition(() => {
      setAnnotations((current) => [...current, annotation]);
      setPending(null);
      setAnnotationMode(false);
      setReviewVisible(true);
    });
  }, [pending]);

  const copyAnnotations = useCallback(async () => {
    await Clipboard.setStringAsync(formatNativeAnnotationsMarkdown(annotations));
  }, [annotations]);

  const verifyAnnotation = useCallback(
    async (annotation: NativeAnnotation) => {
      if (annotation.target.kind !== "native") return;

      const result = await bridge.verifyTarget(annotation.target as NativeAnnotationTarget);
      setVerificationState((current) => ({
        ...current,
        [annotation.id]: result.matched ? "verified" : "changed",
      }));
    },
    [bridge],
  );

  return (
    <InstrumentationRegistryContext.Provider
      value={{ register: registerTarget, unregister: unregisterTarget }}
    >
      <View style={{ flex: 1 }}>
        {children}
        <AgentationOverlay
          annotationMode={annotationMode}
          annotations={annotations}
          bridgeStatus={bridgeStatus}
          pending={pending}
          reviewVisible={reviewVisible}
          verificationState={verificationState}
          onToggleAnnotationMode={() => setAnnotationMode((current) => !current)}
          onOpenReview={() => setReviewVisible(true)}
          onCloseReview={() => setReviewVisible(false)}
          onCapture={(point) => {
            if (!annotationMode) return;
            void preparePending(point);
          }}
          onPendingCommentChange={(value) =>
            setPending((current) => (current ? { ...current, comment: value } : current))
          }
          onSavePending={savePending}
          onDiscardPending={() => setPending(null)}
          onCopyAnnotations={() => {
            void copyAnnotations();
          }}
          onVerifyAnnotation={(annotation) => {
            void verifyAnnotation(annotation);
          }}
        />
      </View>
    </InstrumentationRegistryContext.Provider>
  );
}

export function AgentationNative(props: AgentationNativeProviderProps) {
  return <AgentationNativeProvider {...props} />;
}
