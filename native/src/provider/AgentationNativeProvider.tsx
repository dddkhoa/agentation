import { startTransition, useCallback, useEffect, useState } from "react";
import type { NativeAnnotation, Point } from "@agentation/core";
import * as Clipboard from "expo-clipboard";
import { useWindowDimensions, View } from "react-native";
import { createNativeBridgeClient, type NativeBridgeConfig } from "../bridge/client";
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

  const preparePending = useCallback(
    async (point: Point) => {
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
          setPending({
            point,
            comment: "",
            target: resolved.target,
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

  return (
    <View style={{ flex: 1 }}>
      {children}
        <AgentationOverlay
          annotationMode={annotationMode}
          annotations={annotations}
          bridgeStatus={bridgeStatus}
          pending={pending}
          reviewVisible={reviewVisible}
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
        />
      </View>
  );
}

export function AgentationNative(props: AgentationNativeProviderProps) {
  return <AgentationNativeProvider {...props} />;
}
