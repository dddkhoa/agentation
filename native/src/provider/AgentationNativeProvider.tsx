import { startTransition, useCallback, useEffect, useRef, useState } from "react";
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
import {
  clearNativeAnnotations,
  clearNativeSessionId,
  loadNativeAnnotations,
  loadNativeSessionId,
  saveNativeAnnotations,
  saveNativeSessionId,
} from "../storage";
import {
  createNativeAgentationSyncClient,
  type NativeAgentationSyncClient,
} from "../sync/client";
import { getMissingServerAnnotations, mergeServerAnnotations } from "../sync/merge";
import {
  buildNativeSessionUrl,
  extractNativeAnnotations,
  normalizeNativeAnnotation,
  toServerAnnotation,
} from "../sync/protocol";

type BridgeStatus = "unknown" | "online" | "offline";
type SyncStatus = "disabled" | "connecting" | "connected" | "disconnected";
type SendState = "idle" | "sending" | "sent" | "failed";
type VerificationStatus = "idle" | "verified" | "changed";

export interface AgentationNativeProviderProps extends NativeBridgeConfig {
  children: React.ReactNode;
  storageNamespace?: string;
  copyToClipboard?: boolean;
  endpoint?: string;
  sessionId?: string;
  webhookUrl?: string;
  onAnnotationAdd?: (annotation: NativeAnnotation) => void;
  onAnnotationUpdate?: (annotation: NativeAnnotation) => void;
  onAnnotationDelete?: (annotation: NativeAnnotation) => void;
  onAnnotationsClear?: (annotations: NativeAnnotation[]) => void;
  onCopy?: (markdown: string) => void;
  onSubmit?: (output: string, annotations: NativeAnnotation[]) => void;
  onSessionCreated?: (sessionId: string) => void;
}

function createId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function sortAnnotations(annotations: NativeAnnotation[]): NativeAnnotation[] {
  return [...annotations].sort((left, right) => left.timestamp - right.timestamp);
}

function buildPendingState(annotation: NativeAnnotation): PendingAnnotationState {
  return {
    mode: "edit",
    annotationId: annotation.id,
    point: { x: annotation.x, y: annotation.y },
    comment: annotation.comment,
    target: annotation.target,
  };
}

function buildServerPatch(annotation: NativeAnnotation, sessionUrl: string) {
  return {
    x: annotation.x,
    y: annotation.y,
    comment: annotation.comment,
    element: annotation.element,
    elementPath: annotation.elementPath,
    timestamp: annotation.timestamp,
    boundingBox: annotation.boundingBox,
    target: annotation.target,
    kind: annotation.kind,
    url: annotation.url ?? sessionUrl,
    intent: annotation.intent,
    severity: annotation.severity,
    status: annotation.status,
    thread: annotation.thread,
    screenshotPath: annotation.screenshotPath,
  };
}

function markAnnotationSynced(
  annotation: NativeAnnotation,
  sessionId: string,
  sessionUrl: string,
): NativeAnnotation {
  return {
    ...normalizeNativeAnnotation(annotation),
    sessionId,
    url: annotation.url ?? sessionUrl,
    _syncedTo: sessionId,
  };
}

export function AgentationNativeProvider({
  children,
  storageNamespace,
  copyToClipboard = true,
  endpoint,
  sessionId,
  webhookUrl,
  onAnnotationAdd,
  onAnnotationUpdate,
  onAnnotationDelete,
  onAnnotationsClear,
  onCopy,
  onSubmit,
  onSessionCreated,
  ...bridgeConfig
}: AgentationNativeProviderProps) {
  const viewport = useWindowDimensions();
  const namespace = storageNamespace ?? bridgeConfig.bundleId;
  const sessionUrl = buildNativeSessionUrl({
    platform: bridgeConfig.platform,
    bundleId: bridgeConfig.bundleId,
    sessionName: bridgeConfig.sessionName,
  });

  const [annotationMode, setAnnotationMode] = useState(false);
  const [reviewVisible, setReviewVisible] = useState(false);
  const [annotations, setAnnotations] = useState<NativeAnnotation[]>([]);
  const [pending, setPending] = useState<PendingAnnotationState | null>(null);
  const [bridgeStatus, setBridgeStatus] = useState<BridgeStatus>("unknown");
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(endpoint ? "connecting" : "disabled");
  const [sendState, setSendState] = useState<SendState>("idle");
  const [verificationState, setVerificationState] = useState<Record<string, VerificationStatus>>({});
  const [registry, setRegistry] = useState<TargetRegistry>(new Map());
  const [hydrated, setHydrated] = useState(false);
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(sessionId ?? null);

  const annotationsRef = useRef<NativeAnnotation[]>([]);
  const currentSessionIdRef = useRef<string | null>(sessionId ?? null);
  const syncClientRef = useRef<NativeAgentationSyncClient | null>(null);
  const bridgeRef = useRef(createNativeBridgeClient(bridgeConfig));

  useEffect(() => {
    annotationsRef.current = annotations;
  }, [annotations]);

  useEffect(() => {
    currentSessionIdRef.current = currentSessionId;
  }, [currentSessionId]);

  useEffect(() => {
    syncClientRef.current = endpoint ? createNativeAgentationSyncClient(endpoint) : null;
  }, [endpoint]);

  useEffect(() => {
    bridgeRef.current = createNativeBridgeClient(bridgeConfig);
  }, [
    bridgeConfig.app,
    bridgeConfig.baseUrl,
    bridgeConfig.bundleId,
    bridgeConfig.deviceName,
    bridgeConfig.platform,
    bridgeConfig.relaunch,
    bridgeConfig.runtime?.bundleUrl,
    bridgeConfig.runtime?.launchUrl,
    bridgeConfig.runtime?.metroHost,
    bridgeConfig.runtime?.metroPort,
    bridgeConfig.sessionName,
  ]);

  useEffect(() => {
    let cancelled = false;
    setHydrated(false);

    void loadNativeAnnotations(namespace)
      .then((storedAnnotations) => {
        if (cancelled) return;
        setAnnotations(sortAnnotations(storedAnnotations.map(normalizeNativeAnnotation)));
        setHydrated(true);
      })
      .catch(() => {
        if (cancelled) return;
        setAnnotations([]);
        setHydrated(true);
      });

    return () => {
      cancelled = true;
    };
  }, [namespace]);

  useEffect(() => {
    if (!hydrated) return;
    void saveNativeAnnotations(namespace, annotations).catch(() => undefined);
  }, [annotations, hydrated, namespace]);

  useEffect(() => {
    if (!endpoint) {
      setSyncStatus("disabled");
      if (sessionId) {
        setCurrentSessionId(sessionId);
      }
      return;
    }

    setSyncStatus("connecting");
  }, [endpoint, sessionId]);

  useEffect(() => {
    let cancelled = false;

    void bridgeRef.current
      .health()
      .then((response) => {
        if (cancelled) return;
        setBridgeStatus(response.ok ? "online" : "offline");
      })
      .catch(() => {
        if (cancelled) return;
        setBridgeStatus("offline");
      });

    return () => {
      cancelled = true;
    };
  }, [
    bridgeConfig.app,
    bridgeConfig.baseUrl,
    bridgeConfig.bundleId,
    bridgeConfig.deviceName,
    bridgeConfig.platform,
    bridgeConfig.relaunch,
    bridgeConfig.runtime?.bundleUrl,
    bridgeConfig.runtime?.launchUrl,
    bridgeConfig.runtime?.metroHost,
    bridgeConfig.runtime?.metroPort,
    bridgeConfig.sessionName,
  ]);

  const replaceLocalAnnotation = useCallback(
    (previousId: string, nextAnnotation: NativeAnnotation) => {
      setAnnotations((current) => {
        let replaced = false;
        const next = current.map((annotation) => {
          if (annotation.id !== previousId) {
            return annotation;
          }

          replaced = true;
          return nextAnnotation;
        });

        return sortAnnotations(replaced ? next : [...current, nextAnnotation]);
      });

      if (previousId === nextAnnotation.id) {
        return;
      }

      setVerificationState((current) => {
        if (!(previousId in current)) {
          return current;
        }

        const next = { ...current };
        next[nextAnnotation.id] = current[previousId];
        delete next[previousId];
        return next;
      });
    },
    [],
  );

  const fireWebhook = useCallback(
    async (event: string, payload: Record<string, unknown>): Promise<boolean> => {
      if (!webhookUrl) {
        return false;
      }

      try {
        const response = await fetch(webhookUrl, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            event,
            timestamp: Date.now(),
            sessionId: currentSessionIdRef.current ?? undefined,
            url: sessionUrl,
            ...payload,
          }),
        });

        return response.ok;
      } catch {
        return false;
      }
    },
    [sessionUrl, webhookUrl],
  );

  const pushAnnotationToSession = useCallback(
    async (annotation: NativeAnnotation, targetSessionId: string): Promise<NativeAnnotation> => {
      const client = syncClientRef.current;

      if (!client) {
        throw new Error("Agentation sync client is unavailable.");
      }

      const serverAnnotation = await client.syncAnnotation(
        targetSessionId,
        toServerAnnotation(annotation, sessionUrl),
      );
      const syncedAnnotation = markAnnotationSynced(
        serverAnnotation as NativeAnnotation,
        targetSessionId,
        sessionUrl,
      );

      replaceLocalAnnotation(annotation.id, syncedAnnotation);
      return syncedAnnotation;
    },
    [replaceLocalAnnotation, sessionUrl],
  );

  const syncAnnotationToSession = useCallback(
    async (annotation: NativeAnnotation, targetSessionId?: string): Promise<NativeAnnotation> => {
      const activeSessionId = targetSessionId ?? currentSessionIdRef.current;

      if (!activeSessionId) {
        return annotation;
      }

      try {
        return await pushAnnotationToSession(annotation, activeSessionId);
      } catch {
        return annotation;
      }
    },
    [pushAnnotationToSession],
  );

  const ensureAnnotationOnServer = useCallback(
    async (annotation: NativeAnnotation, targetSessionId: string): Promise<NativeAnnotation> => {
      const client = syncClientRef.current;

      if (!client) {
        return annotation;
      }

      if (annotation._syncedTo === targetSessionId) {
        try {
          const updated = await client.updateAnnotation(
            annotation.id,
            buildServerPatch(annotation, sessionUrl),
          );
          const syncedAnnotation = markAnnotationSynced(
            updated as NativeAnnotation,
            targetSessionId,
            sessionUrl,
          );

          replaceLocalAnnotation(annotation.id, syncedAnnotation);
          return syncedAnnotation;
        } catch {
          try {
            return await pushAnnotationToSession(
              {
                ...annotation,
                _syncedTo: undefined,
              },
              targetSessionId,
            );
          } catch {
            return {
              ...annotation,
              _syncedTo: undefined,
            };
          }
        }
      }

      try {
        return await pushAnnotationToSession(annotation, targetSessionId);
      } catch {
        return {
          ...annotation,
          _syncedTo: undefined,
        };
      }
    },
    [pushAnnotationToSession, replaceLocalAnnotation, sessionUrl],
  );

  useEffect(() => {
    if (!hydrated) {
      return;
    }

    if (!endpoint) {
      return;
    }

    const client = syncClientRef.current;
    if (!client) {
      return;
    }

    let cancelled = false;

    const initializeSession = async () => {
      setSyncStatus("connecting");

      try {
        await client.health();
      } catch {
        if (!cancelled) {
          setSyncStatus("disconnected");
        }
        return;
      }

      const storedSessionId = await loadNativeSessionId(namespace);
      const joinSessionId = sessionId ?? storedSessionId;
      const localAnnotations = annotationsRef.current;

      if (joinSessionId) {
        try {
          const session = await client.getSession(joinSessionId);
          if (cancelled) {
            return;
          }

          const serverAnnotations = extractNativeAnnotations(session.annotations);
          const localToMerge = getMissingServerAnnotations(localAnnotations, serverAnnotations);
          const results = await Promise.allSettled(
            localToMerge.map((annotation) => pushAnnotationToSession(annotation, session.id)),
          );
          const syncedAnnotations = results
            .flatMap((result) => (result.status === "fulfilled" ? [result.value] : []))
            .filter((annotation) => annotation._syncedTo === session.id);
          const failedAnnotations = results.flatMap((result, index) =>
            result.status === "rejected" ? [localToMerge[index]] : [],
          );
          const mergedAnnotations = mergeServerAnnotations(
            serverAnnotations.map((annotation) => markAnnotationSynced(annotation, session.id, sessionUrl)),
            syncedAnnotations,
          );
          const nextAnnotations = sortAnnotations([
            ...mergedAnnotations,
            ...failedAnnotations.filter(
              (annotation) => !mergedAnnotations.some((item) => item.id === annotation.id),
            ),
          ]);

          setAnnotations(nextAnnotations);
          setCurrentSessionId(session.id);
          setSyncStatus("connected");
          await saveNativeSessionId(namespace, session.id);
          return;
        } catch {
          await clearNativeSessionId(namespace);
        }
      }

      try {
        const session = await client.createSession(sessionUrl);
        if (cancelled) {
          return;
        }

        const shouldResyncAllLocal = Boolean(joinSessionId);
        const annotationsToSync = shouldResyncAllLocal
          ? localAnnotations
          : localAnnotations.filter((annotation) => !annotation._syncedTo);
        const results = await Promise.allSettled(
          annotationsToSync.map((annotation) => pushAnnotationToSession(annotation, session.id)),
        );
        const syncedAnnotations = results
          .flatMap((result) => (result.status === "fulfilled" ? [result.value] : []))
          .filter((annotation) => annotation._syncedTo === session.id);
        const syncedIds = new Set(annotationsToSync.map((annotation) => annotation.id));
        const failedAnnotations = results.flatMap((result, index) =>
          result.status === "rejected" ? [annotationsToSync[index]] : [],
        );
        const preservedAnnotations = localAnnotations.filter((annotation) => !syncedIds.has(annotation.id));
        const nextAnnotations = sortAnnotations([
          ...preservedAnnotations,
          ...syncedAnnotations,
          ...failedAnnotations,
        ]);

        setAnnotations(nextAnnotations);
        setCurrentSessionId(session.id);
        setSyncStatus("connected");
        await saveNativeSessionId(namespace, session.id);
        onSessionCreated?.(session.id);
      } catch {
        if (!cancelled) {
          setSyncStatus("disconnected");
        }
      }
    };

    void initializeSession();

    return () => {
      cancelled = true;
    };
  }, [endpoint, hydrated, namespace, onSessionCreated, pushAnnotationToSession, sessionId, sessionUrl]);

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
        await bridgeRef.current.openSession();
        const resolved = await bridgeRef.current.resolveTouch({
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
                  label: localTarget.label ?? resolved.target.label,
                  confidence: "instrumented" as const,
                }
              : resolved.target;

          setPending({
            mode: "create",
            point,
            comment: "",
            target,
          });
          return;
        }

        setPending({
          mode: "create",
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
          mode: "create",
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
      bridgeConfig.bundleId,
      bridgeConfig.platform,
      bridgeConfig.sessionName,
      registry,
      viewport.height,
      viewport.width,
    ],
  );

  const savePending = useCallback(() => {
    if (!pending || !pending.comment.trim()) {
      return;
    }

    if (pending.mode === "edit" && pending.annotationId) {
      const existingAnnotation = annotationsRef.current.find(
        (annotation) => annotation.id === pending.annotationId,
      );

      if (!existingAnnotation) {
        setPending(null);
        return;
      }

      const updatedAnnotation = normalizeNativeAnnotation({
        ...existingAnnotation,
        comment: pending.comment.trim(),
        updatedAt: new Date().toISOString(),
      });

      startTransition(() => {
        setAnnotations((current) =>
          sortAnnotations(
            current.map((annotation) =>
              annotation.id === updatedAnnotation.id ? updatedAnnotation : annotation,
            ),
          ),
        );
        setPending(null);
        setAnnotationMode(false);
        setReviewVisible(true);
      });

      onAnnotationUpdate?.(updatedAnnotation);
      void fireWebhook("annotation.update", { annotation: updatedAnnotation });

      if (endpoint && currentSessionIdRef.current) {
        void ensureAnnotationOnServer(updatedAnnotation, currentSessionIdRef.current);
      }

      return;
    }

    const annotation = normalizeNativeAnnotation({
      id: createId(),
      x: pending.point.x,
      y: pending.point.y,
      comment: pending.comment.trim(),
      element: "",
      elementPath: "",
      timestamp: Date.now(),
      target: pending.target,
      createdAt: new Date().toISOString(),
      status: "pending",
      sessionId: currentSessionIdRef.current ?? undefined,
      url: sessionUrl,
    });

    startTransition(() => {
      setAnnotations((current) => sortAnnotations([...current, annotation]));
      setPending(null);
      setAnnotationMode(false);
      setReviewVisible(true);
    });

    onAnnotationAdd?.(annotation);
    void fireWebhook("annotation.add", { annotation });

    if (endpoint && currentSessionIdRef.current) {
      void syncAnnotationToSession(annotation, currentSessionIdRef.current);
    }
  }, [
    endpoint,
    ensureAnnotationOnServer,
    fireWebhook,
    onAnnotationAdd,
    onAnnotationUpdate,
    pending,
    sessionUrl,
    syncAnnotationToSession,
  ]);

  const copyAnnotations = useCallback(async () => {
    const output = formatNativeAnnotationsMarkdown(annotationsRef.current);

    if (copyToClipboard) {
      try {
        await Clipboard.setStringAsync(output);
      } catch {
        // Ignore clipboard failures and still surface the markdown through the callback.
      }
    }

    onCopy?.(output);
  }, [copyToClipboard, onCopy]);

  const verifyAnnotation = useCallback(async (annotation: NativeAnnotation) => {
    if (annotation.target.kind !== "native") {
      return;
    }

    try {
      const result = await bridgeRef.current.verifyTarget(annotation.target as NativeAnnotationTarget);
      setVerificationState((current) => ({
        ...current,
        [annotation.id]: result.matched ? "verified" : "changed",
      }));
    } catch {
      setBridgeStatus("offline");
      setVerificationState((current) => ({
        ...current,
        [annotation.id]: "changed",
      }));
    }
  }, []);

  const deleteAnnotation = useCallback(
    (annotation: NativeAnnotation) => {
      setAnnotations((current) => current.filter((item) => item.id !== annotation.id));
      setVerificationState((current) => {
        if (!(annotation.id in current)) {
          return current;
        }

        const next = { ...current };
        delete next[annotation.id];
        return next;
      });

      if (pending?.annotationId === annotation.id) {
        setPending(null);
      }

      onAnnotationDelete?.(annotation);
      void fireWebhook("annotation.delete", { annotation });

      if (endpoint && annotation._syncedTo) {
        void syncClientRef.current?.deleteAnnotation(annotation.id).catch(() => undefined);
      }
    },
    [endpoint, fireWebhook, onAnnotationDelete, pending?.annotationId],
  );

  const clearAllAnnotations = useCallback(() => {
    const existingAnnotations = annotationsRef.current;

    if (existingAnnotations.length === 0) {
      return;
    }

    setAnnotations([]);
    setVerificationState({});
    setPending(null);

    onAnnotationsClear?.(existingAnnotations);
    void fireWebhook("annotations.clear", { annotations: existingAnnotations });
    void clearNativeAnnotations(namespace).catch(() => undefined);

    if (endpoint) {
      void Promise.allSettled(
        existingAnnotations
          .filter((annotation) => annotation._syncedTo)
          .map((annotation) => syncClientRef.current?.deleteAnnotation(annotation.id)),
      );
    }
  }, [endpoint, fireWebhook, namespace, onAnnotationsClear]);

  const sendAnnotations = useCallback(async () => {
    const currentAnnotations = annotationsRef.current;
    if (currentAnnotations.length === 0) {
      return;
    }

    const output = formatNativeAnnotationsMarkdown(currentAnnotations);
    onSubmit?.(output, currentAnnotations);
    const localSubmitHandled = Boolean(onSubmit);

    setSendState("sending");

    let requestSucceeded = false;
    const activeSessionId = currentSessionIdRef.current;

    if (endpoint && activeSessionId) {
      try {
        await Promise.allSettled(
          currentAnnotations.map((annotation) => ensureAnnotationOnServer(annotation, activeSessionId)),
        );
        const response = await syncClientRef.current?.requestAction(activeSessionId, output);
        requestSucceeded = Boolean(response?.success);
      } catch {
        requestSucceeded = false;
      }
    }

    const webhookSucceeded = await fireWebhook("submit", {
      output,
      annotations: annotationsRef.current,
    });

    const sent = requestSucceeded || webhookSucceeded || localSubmitHandled;
    setSendState(sent ? "sent" : "failed");

    setTimeout(() => {
      setSendState("idle");
    }, 2500);
  }, [endpoint, ensureAnnotationOnServer, fireWebhook, onSubmit]);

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
          syncStatus={syncStatus}
          sendState={sendState}
          pending={pending}
          reviewVisible={reviewVisible}
          verificationState={verificationState}
          onToggleAnnotationMode={() => setAnnotationMode((current) => !current)}
          onOpenReview={() => setReviewVisible(true)}
          onCloseReview={() => setReviewVisible(false)}
          onCapture={(point) => {
            if (!annotationMode) {
              return;
            }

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
          onSendAnnotations={() => {
            void sendAnnotations();
          }}
          onClearAnnotations={clearAllAnnotations}
          onEditAnnotation={(annotation) => {
            setPending(buildPendingState(annotation));
            setReviewVisible(false);
          }}
          onDeleteAnnotation={deleteAnnotation}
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
