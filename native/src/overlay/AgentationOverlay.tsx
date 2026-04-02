import type { NativeAnnotation, NativeAnnotationTarget, Point } from "@agentation/core";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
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
            <Text style={styles.captureTitle}>Tap to annotate</Text>
            <Text style={styles.captureText}>Agentation is capturing this screen.</Text>
          </View>
        </Pressable>
      ) : null}

      <View pointerEvents="box-none" style={styles.toolbarRoot}>
        <View style={styles.toolbarCard}>
          <Text style={styles.toolbarTitle}>Agentation</Text>
          <Text style={styles.toolbarStatus}>{bridgeTone(bridgeStatus)}</Text>

          <Pressable
            accessibilityLabel="Toggle annotation mode"
            accessibilityRole="switch"
            accessibilityState={{ checked: annotationMode }}
            style={styles.toolbarRow}
            onPress={onToggleAnnotationMode}
          >
            <Text style={styles.toolbarLabel}>Annotate</Text>
            <View pointerEvents="none">
              <Switch value={annotationMode} onValueChange={onToggleAnnotationMode} />
            </View>
          </Pressable>

          <Pressable
            accessibilityLabel="Open annotations list"
            accessibilityRole="button"
            style={styles.toolbarButton}
            onPress={onOpenReview}
          >
            <Text style={styles.toolbarButtonText}>Annotations ({annotations.length})</Text>
          </Pressable>

          <Pressable
            accessibilityLabel="Copy annotations output"
            accessibilityRole="button"
            style={styles.toolbarButton}
            onPress={onCopyAnnotations}
          >
            <Text style={styles.toolbarButtonText}>Copy Output</Text>
          </Pressable>
        </View>
      </View>

      <Modal animationType="slide" transparent visible={Boolean(pending)} onRequestClose={onDiscardPending}>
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

      <Modal animationType="slide" transparent visible={reviewVisible} onRequestClose={onCloseReview}>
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
    backgroundColor: "rgba(9, 18, 35, 0.16)",
    zIndex: 30,
  },
  captureHint: {
    position: "absolute",
    top: 54,
    alignSelf: "center",
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: "#0b1c36",
  },
  captureTitle: {
    color: "#f4f7fb",
    fontSize: 14,
    fontWeight: "700",
  },
  captureText: {
    marginTop: 4,
    color: "#bfd0eb",
    fontSize: 12,
  },
  toolbarRoot: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: "flex-end",
    alignItems: "flex-end",
    padding: 18,
    zIndex: 40,
  },
  toolbarCard: {
    width: 188,
    borderRadius: 20,
    backgroundColor: "#0b1c36",
    padding: 14,
    shadowColor: "#0b1c36",
    shadowOpacity: 0.25,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  },
  toolbarTitle: {
    color: "#f4f7fb",
    fontSize: 16,
    fontWeight: "700",
  },
  toolbarStatus: {
    marginTop: 4,
    color: "#99b6df",
    fontSize: 12,
  },
  toolbarRow: {
    marginTop: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  toolbarLabel: {
    color: "#dce7f6",
    fontSize: 13,
  },
  toolbarButton: {
    marginTop: 10,
    borderRadius: 14,
    backgroundColor: "#17457a",
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  toolbarButtonText: {
    color: "#f4f7fb",
    fontSize: 13,
    fontWeight: "600",
    textAlign: "center",
  },
  modalBackdrop: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(7, 13, 23, 0.36)",
  },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    backgroundColor: "#f8fbff",
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 28,
  },
  reviewSheet: {
    maxHeight: "72%",
  },
  sheetTitle: {
    color: "#10213e",
    fontSize: 20,
    fontWeight: "700",
  },
  sheetMeta: {
    marginTop: 6,
    color: "#38547f",
    fontSize: 13,
  },
  sheetWarning: {
    marginTop: 8,
    color: "#9a4e0d",
    fontSize: 12,
  },
  input: {
    minHeight: 120,
    marginTop: 14,
    borderRadius: 18,
    backgroundColor: "#e8f0fb",
    paddingHorizontal: 14,
    paddingVertical: 14,
    color: "#10213e",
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
    borderRadius: 14,
    backgroundColor: "#dfe9f7",
    paddingVertical: 12,
  },
  secondaryButtonText: {
    color: "#27446f",
    fontSize: 14,
    fontWeight: "600",
    textAlign: "center",
  },
  primaryButton: {
    flex: 1,
    borderRadius: 14,
    backgroundColor: "#17457a",
    paddingVertical: 12,
  },
  primaryButtonText: {
    color: "#f4f7fb",
    fontSize: 14,
    fontWeight: "700",
    textAlign: "center",
  },
  reviewList: {
    paddingTop: 16,
    gap: 12,
  },
  reviewCard: {
    borderRadius: 18,
    backgroundColor: "#edf3fb",
    padding: 14,
    gap: 8,
  },
  reviewTitle: {
    color: "#10213e",
    fontSize: 14,
    fontWeight: "700",
  },
  reviewComment: {
    color: "#38547f",
    fontSize: 13,
  },
});
