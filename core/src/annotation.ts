export type Rect = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type Point = {
  x: number;
  y: number;
};

export type Viewport = {
  width: number;
  height: number;
};

export type AnnotationIntent = "fix" | "change" | "question" | "approve";
export type AnnotationSeverity = "blocking" | "important" | "suggestion";
export type AnnotationStatus = "pending" | "acknowledged" | "resolved" | "dismissed";

export type ThreadMessage = {
  id: string;
  role: "human" | "agent";
  content: string;
  timestamp: number;
};

export type SessionStatus = "active" | "approved" | "closed";

export type Session = {
  id: string;
  url: string;
  status: SessionStatus;
  createdAt: string;
  updatedAt?: string;
  projectId?: string;
  metadata?: Record<string, unknown>;
};

export type WebAnnotationTarget = {
  kind: "web";
  element?: string;
  elementPath?: string;
  selectedText?: string;
  boundingBox?: Rect;
  nearbyText?: string;
  cssClasses?: string;
  nearbyElements?: string;
  computedStyles?: string;
  fullPath?: string;
  accessibility?: string;
  isMultiSelect?: boolean;
  isFixed?: boolean;
  reactComponents?: string;
  sourceFile?: string;
  elementBoundingBoxes?: Rect[];
};

export type NativeTargetConfidence =
  | "exact-contained"
  | "contained"
  | "nearest-visible"
  | "instrumented";

export type NativeAnnotationTarget = {
  kind: "native";
  platform: "ios" | "android";
  bundleId: string;
  sessionName: string;
  surface: "app";
  ref: string;
  type: string;
  label?: string;
  identifier?: string;
  rect: Rect;
  hittable: boolean;
  confidence: NativeTargetConfidence;
  agentationId?: string;
};

export type NativeAreaAnnotationTarget = {
  kind: "native-area";
  platform: "ios" | "android";
  bundleId: string;
  sessionName: string;
  point: Point;
  viewport: Viewport;
  reason: "bridge-unavailable" | "unresolved-target";
};

export type AnnotationTarget =
  | WebAnnotationTarget
  | NativeAnnotationTarget
  | NativeAreaAnnotationTarget;

export type AnnotationKind = "feedback" | "placement" | "rearrange";

export type LegacyWebAnnotation = {
  id: string;
  x: number; // % of viewport width
  y: number; // px from top of document (absolute) OR viewport (if isFixed)
  comment: string;
  element: string;
  elementPath: string;
  timestamp: number;
  selectedText?: string;
  boundingBox?: Rect;
  nearbyText?: string;
  cssClasses?: string;
  nearbyElements?: string;
  computedStyles?: string;
  fullPath?: string;
  accessibility?: string;
  isMultiSelect?: boolean;
  isFixed?: boolean;
  reactComponents?: string;
  sourceFile?: string;
  drawingIndex?: number;
  elementBoundingBoxes?: Rect[];
  kind?: AnnotationKind;
  target?: WebAnnotationTarget;
  placement?: {
    componentType: string;
    width: number;
    height: number;
    scrollY: number;
    text?: string;
  };
  rearrange?: {
    selector: string;
    label: string;
    tagName: string;
    originalRect: Rect;
    currentRect: Rect;
  };
  sessionId?: string;
  url?: string;
  intent?: AnnotationIntent;
  severity?: AnnotationSeverity;
  status?: AnnotationStatus;
  thread?: ThreadMessage[];
  createdAt?: string;
  updatedAt?: string;
  resolvedAt?: string;
  resolvedBy?: "human" | "agent";
  authorId?: string;
  screenshotPath?: string;
  _syncedTo?: string;
};

export type NativeAnnotationSummary = {
  x: number;
  y: number;
  element: string;
  elementPath: string;
  boundingBox?: Rect;
};

export type NativeAnnotation = {
  id: string;
  x: number;
  y: number;
  comment: string;
  element: string;
  elementPath: string;
  timestamp: number;
  boundingBox?: Rect;
  target: NativeAnnotationTarget | NativeAreaAnnotationTarget;
  kind?: AnnotationKind;
  sessionId?: string;
  url?: string;
  intent?: AnnotationIntent;
  severity?: AnnotationSeverity;
  status?: AnnotationStatus;
  thread?: ThreadMessage[];
  createdAt?: string;
  updatedAt?: string;
  resolvedAt?: string;
  resolvedBy?: "human" | "agent";
  authorId?: string;
  screenshotPath?: string;
  _syncedTo?: string;
};

export type AnyAnnotation = LegacyWebAnnotation | NativeAnnotation;

// Backward-compatible alias used by the existing web package.
export type Annotation = LegacyWebAnnotation;

export type SessionWithAnnotations = Session & {
  annotations: Annotation[];
};

export type AnySessionWithAnnotations = Session & {
  annotations: AnyAnnotation[];
};

export type ActionRequest = {
  sessionId: string;
  annotations: AnyAnnotation[];
  output: string;
  timestamp: string;
};
