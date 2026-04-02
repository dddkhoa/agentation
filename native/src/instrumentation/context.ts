import { createContext } from "react";
import type { RegisteredTarget } from "./registry";

export interface InstrumentationRegistryApi {
  register(target: RegisteredTarget): void;
  unregister(key: string): void;
}

export const InstrumentationRegistryContext = createContext<InstrumentationRegistryApi | null>(null);
