import { useContext } from "react";
import { CallContext, type CallContextValue } from "../context/call-context";

export function useCall(): CallContextValue {
  const ctx = useContext(CallContext);
  if (!ctx) {
    throw new Error("useCall debe usarse dentro de un CallProvider.");
  }
  return ctx;
}
