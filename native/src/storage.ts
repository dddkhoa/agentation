import AsyncStorage from "@react-native-async-storage/async-storage";
import type { NativeAnnotation } from "@agentation/core";

function buildKey(namespace: string): string {
  return `agentation-native:${namespace}`;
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
