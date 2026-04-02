import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/index.ts"],
  format: ["esm", "cjs"],
  dts: true,
  sourcemap: true,
  clean: true,
  treeshake: true,
  external: [
    "react",
    "react-native",
    "@agentation/core",
    "@react-native-async-storage/async-storage",
    "expo-clipboard",
  ],
});
