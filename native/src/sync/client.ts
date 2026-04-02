import type {
  ActionRequest,
  AnyAnnotation,
  AnySessionWithAnnotations,
  Session,
} from "@agentation/core";

export type ActionResponse = {
  success: boolean;
  annotationCount: number;
  delivered: {
    sseListeners: number;
    webhooks: number;
    total: number;
  };
};

export interface NativeAgentationSyncClient {
  health(): Promise<{ status: string; mode?: string }>;
  createSession(url: string): Promise<Session>;
  getSession(sessionId: string): Promise<AnySessionWithAnnotations>;
  syncAnnotation(sessionId: string, annotation: AnyAnnotation): Promise<AnyAnnotation>;
  updateAnnotation(annotationId: string, data: Partial<AnyAnnotation>): Promise<AnyAnnotation>;
  deleteAnnotation(annotationId: string): Promise<void>;
  requestAction(sessionId: string, output: string): Promise<ActionResponse>;
}

async function parseJson<T>(response: Response): Promise<T> {
  const payload = (await response.json()) as T & { error?: string };

  if (!response.ok) {
    throw new Error(payload.error ?? `Request failed with status ${response.status}.`);
  }

  return payload;
}

export function createNativeAgentationSyncClient(endpoint: string): NativeAgentationSyncClient {
  return {
    async health() {
      const response = await fetch(`${endpoint}/health`);
      return await parseJson<{ status: string; mode?: string }>(response);
    },
    async createSession(url) {
      const response = await fetch(`${endpoint}/sessions`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ url }),
      });

      return await parseJson<Session>(response);
    },
    async getSession(sessionId) {
      const response = await fetch(`${endpoint}/sessions/${sessionId}`);
      return await parseJson<AnySessionWithAnnotations>(response);
    },
    async syncAnnotation(sessionId, annotation) {
      const response = await fetch(`${endpoint}/sessions/${sessionId}/annotations`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(annotation),
      });

      return await parseJson<AnyAnnotation>(response);
    },
    async updateAnnotation(annotationId, data) {
      const response = await fetch(`${endpoint}/annotations/${annotationId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(data),
      });

      return await parseJson<AnyAnnotation>(response);
    },
    async deleteAnnotation(annotationId) {
      const response = await fetch(`${endpoint}/annotations/${annotationId}`, {
        method: "DELETE",
      });

      await parseJson<{ deleted: true; annotationId: string }>(response);
    },
    async requestAction(sessionId, output) {
      const response = await fetch(`${endpoint}/sessions/${sessionId}/action`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ output }),
      });

      return await parseJson<ActionResponse>(response);
    },
  };
}

export type { ActionRequest };
