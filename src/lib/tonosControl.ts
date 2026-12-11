export type TonoControl = "normal" | "encendido" | "apagado" | "compartiendo" | "abierto" | "oscuro" | "colgar" | "noDisponible";

const tonos: Record<TonoControl, string> = {
  normal: "border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
  encendido: "border-slate-200 bg-white text-blue-600 hover:bg-slate-50",
  apagado: "border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100/70",
  compartiendo: "border-blue-600 bg-blue-600 text-white hover:bg-blue-700",
  abierto: "border-blue-200 bg-blue-50 text-blue-600",
  oscuro: "border-slate-900 bg-slate-900 text-white",
  colgar: "border-rose-600 bg-rose-600 text-white hover:bg-rose-700",
  noDisponible: "border-slate-200 bg-slate-100 text-slate-400",
};

export function clasesDeTono(tono: TonoControl): string {
  return tonos[tono];
}
