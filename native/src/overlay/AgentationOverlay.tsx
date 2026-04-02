import type { NativeAnnotation, NativeAnnotationTarget, Point } from "@agentation/core";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

export interface PendingAnnotationState {
  point: Point;
  comment: string;
  bridgeMessage?: string;
  target: NativeAnnotation["target"];
}

export interface VerificationState {
  [annotationId: string]: "idle" | "verified" | "changed";
}

export interface AgentationOverlayProps {
  annotationMode: boolean;
  annotations: NativeAnnotation[];
  bridgeStatus: "unknown" | "online" | "offline";
  pending: PendingAnnotationState | null;
  reviewVisible: boolean;
  verificationState: VerificationState;
  onToggleAnnotationMode(): void;
  onOpenReview(): void;
  onCloseReview(): void;
  onCapture(point: Point): void;
  onPendingCommentChange(value: string): void;
  onSavePending(): void;
  onDiscardPending(): void;
  onCopyAnnotations(): void;
  onVerifyAnnotation(annotation: NativeAnnotation): void;
}

function targetLabel(target: NativeAnnotation["target"]): string {
  if (target.kind === "native") {
    return target.label ?? target.identifier ?? target.type;
  }

  return `Area (${Math.round(target.point.x)}, ${Math.round(target.point.y)})`;
}

function bridgeTone(bridgeStatus: AgentationOverlayProps["bridgeStatus"]): string {
  switch (bridgeStatus) {
    case "online":
      return "Bridge online";
    case "offline":
      return "Bridge offline";
    default:
      return "Bridge pending";
  }
}

function canVerify(
  annotation: NativeAnnotation,
): annotation is NativeAnnotation & { target: NativeAnnotationTarget } {
  return annotation.target.kind === "native";
}

function bridgeAccent(
  bridgeStatus: AgentationOverlayProps["bridgeStatus"],
): string {
  switch (bridgeStatus) {
    case "online":
      return "#22c55e";
    case "offline":
      return "#ef4444";
    default:
      return "#f59e0b";
  }
}

interface ToolbarActionProps {
  accessibilityLabel: string;
  active?: boolean;
  badge?: number;
  label: string;
  onPress(): void;
}

function ToolbarAction({
  accessibilityLabel,
  active = false,
  badge,
  label,
  onPress,
}: ToolbarActionProps) {
  return (
    <Pressable
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.controlButton,
        active ? styles.controlButtonActive : null,
        pressed ? styles.controlButtonPressed : null,
      ]}
      onPress={onPress}
    >
      <Text style={[styles.controlButtonText, active ? styles.controlButtonTextActive : null]}>
        {label}
      </Text>
      {typeof badge === "number" && badge > 0 ? (
        <View style={styles.controlBadge}>
          <Text style={styles.controlBadgeText}>{badge}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

export function AgentationOverlay({
  annotationMode,
  annotations,
  bridgeStatus,
  pending,
  reviewVisible,
  verificationState,
  onToggleAnnotationMode,
  onOpenReview,
  onCloseReview,
  onCapture,
  onPendingCommentChange,
  onSavePending,
  onDiscardPending,
  onCopyAnnotations,
  onVerifyAnnotation,
}: AgentationOverlayProps) {
  return (
    <>
      {annotationMode ? (
        <Pressable
          accessibilityLabel="Agentation capture overlay"
          accessibilityRole="button"
          style={styles.captureLayer}
          onPress={(event) =>
            onCapture({
              x: event.nativeEvent.pageX,
              y: event.nativeEvent.pageY,
            })
          }
        >
          <View style={styles.captureHint}>
            <View style={styles.captureHeader}>
              <View style={styles.captureDot} />
              <Text style={styles.captureTitle}>Agentation Capture</Text>
            </View>
            <Text style={styles.captureText}>Tap any visible element to add a native annotation.</Text>
          </View>
        </Pressable>
      ) : null}

      <View pointerEvents="box-none" style={styles.toolbarRoot}>
        <View style={styles.toolbarCard}>
          <View style={styles.brandBlock}>
            <Text style={styles.toolbarTitle}>Agentation</Text>
            <View style={styles.toolbarStatusRow}>
              <View style={[styles.toolbarStatusDot, { backgroundColor: bridgeAccent(bridgeStatus) }]} />
              <Text style={styles.toolbarStatus}>{bridgeTone(bridgeStatus)}</Text>
            </View>
          </View>

          <View style={styles.toolbarActions}>
            <ToolbarAction
              accessibilityLabel="Toggle annotation mode"
              active={annotationMode}
              label="Add"
              onPress={onToggleAnnotationMode}
            />

            <ToolbarAction
              accessibilityLabel="Open annotations list"
              badge={annotations.length}
              label="List"
              onPress={onOpenReview}
            />

            <ToolbarAction
              accessibilityLabel="Copy annotations output"
              label="Copy"
              onPress={onCopyAnnotations}
            />
          </View>
        </View>
      </View>

      <Modal animationType="fade" transparent visible={Boolean(pending)} onRequestClose={onDiscardPending}>
        <View style={styles.modalBackdrop}>
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>New Annotation</Text>
            <Text style={styles.sheetMeta}>{pending ? targetLabel(pending.target) : ""}</Text>
            {pending?.bridgeMessage ? <Text style={styles.sheetWarning}>{pending.bridgeMessage}</Text> : null}
            <TextInput
              accessibilityLabel="Annotation comment"
              multiline
              placeholder="Describe the issue"
              returnKeyType="done"
              keyboardAppearance="dark"
              placeholderTextColor="rgba(255, 255, 255, 0.35)"
              style={styles.input}
              value={pending?.comment ?? ""}
              onChangeText={onPendingCommentChange}
            />
            <View style={styles.sheetActions}>
              <Pressable
                accessibilityLabel="Discard annotation"
                accessibilityRole="button"
                style={styles.secondaryButton}
                onPress={onDiscardPending}
              >
                <Text style={styles.secondaryButtonText}>Discard</Text>
              </Pressable>
              <Pressable
                accessibilityLabel="Save annotation"
                accessibilityRole="button"
                style={styles.primaryButton}
                onPress={onSavePending}
              >
                <Text style={styles.primaryButtonText}>Save</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <Modal animationType="fade" transparent visible={reviewVisible} onRequestClose={onCloseReview}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.sheet, styles.reviewSheet]}>
            <Text style={styles.sheetTitle}>Recorded Annotations</Text>
            <ScrollView contentContainerStyle={styles.reviewList}>
              {annotations.map((annotation) => (
                <View key={annotation.id} style={styles.reviewCard}>
                  <Text style={styles.reviewTitle}>{targetLabel(annotation.target)}</Text>
                  <Text style={styles.reviewComment}>{annotation.comment}</Text>
                  {canVerify(annotation) ? (
                    <Pressable
                      accessibilityLabel={`Verify annotation ${annotation.id}`}
                      accessibilityRole="button"
                      style={styles.secondaryButton}
                      onPress={() => onVerifyAnnotation(annotation)}
                    >
                      <Text style={styles.secondaryButtonText}>
                        Verify ({verificationState[annotation.id] ?? "idle"})
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
              ))}
            </ScrollView>
            <View style={styles.sheetActions}>
              <Pressable
                accessibilityLabel="Close annotations list"
                accessibilityRole="button"
                style={styles.secondaryButton}
                onPress={onCloseReview}
              >
                <Text style={styles.secondaryButtonText}>Close</Text>
              </Pressable>
              <Pressable
                accessibilityLabel="Copy annotations markdown"
                accessibilityRole="button"
                style={styles.primaryButton}
                onPress={onCopyAnnotations}
              >
                <Text style={styles.primaryButtonText}>Copy Markdown</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  captureLayer: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0, 0, 0, 0.12)",
    zIndex: 30,
  },
  captureHint: {
    position: "absolute",
    top: 54,
    alignSelf: "center",
    width: 280,
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: "#1a1a1a",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.08)",
    shadowColor: "#000",
    shadowOpacity: 0.28,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 12,
  },
  captureHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  captureDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#3c82f7",
  },
  captureTitle: {
    color: "rgba(255, 255, 255, 0.92)",
    fontSize: 13,
    fontWeight: "700",
  },
  captureText: {
    marginTop: 8,
    color: "rgba(255, 255, 255, 0.6)",
    fontSize: 12,
    lineHeight: 17,
  },
  toolbarRoot: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: "flex-end",
    alignItems: "flex-end",
    padding: 20,
    zIndex: 40,
  },
  toolbarCard: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 24,
    backgroundColor: "#1a1a1a",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.06)",
    shadowColor: "#000",
    shadowOpacity: 0.25,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  },
  brandBlock: {
    paddingLeft: 6,
    paddingRight: 10,
    marginRight: 8,
  },
  toolbarTitle: {
    color: "#fff",
    fontSize: 13,
    fontWeight: "700",
    letterSpacing: -0.2,
  },
  toolbarStatusRow: {
    marginTop: 3,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  toolbarStatus: {
    color: "rgba(255, 255, 255, 0.5)",
    fontSize: 11,
  },
  toolbarStatusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  toolbarActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  controlButton: {
    position: "relative",
    minWidth: 48,
    height: 34,
    borderRadius: 17,
    paddingHorizontal: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "transparent",
  },
  controlButtonActive: {
    backgroundColor: "rgba(60, 130, 247, 0.25)",
  },
  controlButtonPressed: {
    transform: [{ scale: 0.96 }],
  },
  controlButtonText: {
    color: "rgba(255, 255, 255, 0.85)",
    fontSize: 12,
    fontWeight: "600",
  },
  controlButtonTextActive: {
    color: "#3c82f7",
  },
  controlBadge: {
    position: "absolute",
    top: 2,
    right: 2,
    minWidth: 16,
    height: 16,
    paddingHorizontal: 4,
    borderRadius: 8,
    backgroundColor: "#3c82f7",
    alignItems: "center",
    justifyContent: "center",
  },
  controlBadgeText: {
    color: "#fff",
    fontSize: 10,
    fontWeight: "700",
  },
  modalBackdrop: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
    backgroundColor: "rgba(0, 0, 0, 0.28)",
  },
  sheet: {
    width: "100%",
    maxWidth: 320,
    borderRadius: 16,
    backgroundColor: "#1a1a1a",
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 18,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.08)",
    shadowColor: "#000",
    shadowOpacity: 0.3,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 14 },
    elevation: 16,
  },
  reviewSheet: {
    maxHeight: "78%",
  },
  sheetTitle: {
    color: "#fff",
    fontSize: 18,
    fontWeight: "700",
  },
  sheetMeta: {
    marginTop: 6,
    color: "rgba(255, 255, 255, 0.5)",
    fontSize: 12,
  },
  sheetWarning: {
    marginTop: 8,
    color: "#f59e0b",
    fontSize: 12,
    lineHeight: 17,
  },
  input: {
    minHeight: 110,
    marginTop: 14,
    borderRadius: 8,
    backgroundColor: "rgba(255, 255, 255, 0.05)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.15)",
    paddingHorizontal: 14,
    paddingVertical: 14,
    color: "#fff",
    fontSize: 13,
    textAlignVertical: "top",
  },
  sheetActions: {
    marginTop: 16,
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
  },
  secondaryButton: {
    flex: 1,
    borderRadius: 999,
    backgroundColor: "rgba(255, 255, 255, 0.05)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.08)",
    paddingVertical: 11,
  },
  secondaryButtonText: {
    color: "rgba(255, 255, 255, 0.82)",
    fontSize: 13,
    fontWeight: "600",
    textAlign: "center",
  },
  primaryButton: {
    flex: 1,
    borderRadius: 999,
    backgroundColor: "#3c82f7",
    paddingVertical: 11,
  },
  primaryButtonText: {
    color: "#fff",
    fontSize: 13,
    fontWeight: "700",
    textAlign: "center",
  },
  reviewList: {
    paddingTop: 14,
    gap: 12,
  },
  reviewCard: {
    borderRadius: 12,
    backgroundColor: "rgba(255, 255, 255, 0.05)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.06)",
    padding: 14,
    gap: 8,
  },
  reviewTitle: {
    color: "#fff",
    fontSize: 13,
    fontWeight: "700",
  },
  reviewComment: {
    color: "rgba(255, 255, 255, 0.72)",
    fontSize: 13,
    lineHeight: 18,
  },
});
