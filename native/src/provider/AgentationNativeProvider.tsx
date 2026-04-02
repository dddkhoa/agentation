import { startTransition, useCallback, useEffect, useState } from "react";
import type { NativeAnnotation, Point } from "@agentation/core";
import { useWindowDimensions, View } from "react-native";
import { AgentationOverlay, type PendingAnnotationState } from "../overlay/AgentationOverlay";
import { loadNativeAnnotations, saveNativeAnnotations } from "../storage";

export interface AgentationNativeProviderProps {
  children: React.ReactNode;
  platform: "ios" | "android";
  bundleId: string;
  sessionName: string;
  storageNamespace?: string;
}

function createId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function AgentationNativeProvider({
  children,
  platform,
  bundleId,
  sessionName,
  storageNamespace,
}: AgentationNativeProviderProps) {
  const viewport = useWindowDimensions();
  const [annotationMode, setAnnotationMode] = useState(false);
  const [reviewVisible, setReviewVisible] = useState(false);
  const [annotations, setAnnotations] = useState<NativeAnnotation[]>([]);
  const [pending, setPending] = useState<PendingAnnotationState | null>(null);

  const namespace = storageNamespace ?? bundleId;

  useEffect(() => {
    loadNativeAnnotations(namespace).then(setAnnotations).catch(() => setAnnotations([]));
  }, [namespace]);

  useEffect(() => {
    saveNativeAnnotations(namespace, annotations).catch(() => undefined);
  }, [annotations, namespace]);

  const preparePending = useCallback(
    (point: Point) => {
      setPending({
        point,
        comment: "",
        target: {
          kind: "native-area",
          platform,
          bundleId,
          sessionName,
          point,
          viewport: {
            width: viewport.width,
            height: viewport.height,
          },
          reason: "unresolved-target",
        },
      });
    },
    [bundleId, platform, sessionName, viewport.height, viewport.width],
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

  return (
    <View style={{ flex: 1 }}>
      {children}
        <AgentationOverlay
          annotationMode={annotationMode}
          annotations={annotations}
          pending={pending}
          reviewVisible={reviewVisible}
          onToggleAnnotationMode={() => setAnnotationMode((current) => !current)}
        onOpenReview={() => setReviewVisible(true)}
        onCloseReview={() => setReviewVisible(false)}
          onCapture={(point) => {
            if (!annotationMode) return;
            preparePending(point);
          }}
        onPendingCommentChange={(value) =>
          setPending((current) => (current ? { ...current, comment: value } : current))
        }
        onSavePending={savePending}
        onDiscardPending={() => setPending(null)}
      />
    </View>
  );
}

export function AgentationNative(props: AgentationNativeProviderProps) {
  return <AgentationNativeProvider {...props} />;
}
