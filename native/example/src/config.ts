export const exampleAgentationConfig = {
  baseUrl: "http://127.0.0.1:4737",
  endpoint: "http://127.0.0.1:4747",
  sessionName: "agentation-example-ios",
  platform: "ios" as const,
  app: "Agentation Native Example",
  bundleId: "com.agentation.nativeexample",
  storageNamespace: "agentation-example-ios",
  runtime: {
    metroHost: "127.0.0.1",
    metroPort: 8081,
  },
};
