import AsyncStorage from "@react-native-async-storage/async-storage";
import type { NativeAnnotation } from "@agentation/core";

const SESSION_PREFIX = "agentation-native-session:";

function buildKey(namespace: string): string {
  return `agentation-native:${namespace}`;
}

function buildSessionKey(namespace: string): string {
  return `${SESSION_PREFIX}${namespace}`;
}

export async function loadNativeAnnotations(namespace: string): Promise<NativeAnnotation[]> {
  const raw = await AsyncStorage.getItem(buildKey(namespace));
  if (!raw) return [];

  try {
    const parsed = JSON.parse(raw) as NativeAnnotation[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function saveNativeAnnotations(
  namespace: string,
  annotations: NativeAnnotation[],
): Promise<void> {
  await AsyncStorage.setItem(buildKey(namespace), JSON.stringify(annotations));
}

export async function clearNativeAnnotations(namespace: string): Promise<void> {
  await AsyncStorage.removeItem(buildKey(namespace));
}

export async function loadNativeSessionId(namespace: string): Promise<string | null> {
  return await AsyncStorage.getItem(buildSessionKey(namespace));
}

export async function saveNativeSessionId(namespace: string, sessionId: string): Promise<void> {
  await AsyncStorage.setItem(buildSessionKey(namespace), sessionId);
}

export async function clearNativeSessionId(namespace: string): Promise<void> {
  await AsyncStorage.removeItem(buildSessionKey(namespace));
}

export async function saveNativeAnnotationsWithSyncMarker(
  namespace: string,
  annotations: NativeAnnotation[],
  sessionId: string,
): Promise<void> {
  const marked = annotations.map((annotation) => ({
    ...annotation,
    _syncedTo: sessionId,
  }));

  await saveNativeAnnotations(namespace, marked);
}

export async function getUnsyncedNativeAnnotations(
  namespace: string,
  sessionId?: string,
): Promise<NativeAnnotation[]> {
  const annotations = await loadNativeAnnotations(namespace);

  return annotations.filter((annotation) => {
    if (!annotation._syncedTo) return true;
    if (sessionId && annotation._syncedTo !== sessionId) return true;
    return false;
  });
}
