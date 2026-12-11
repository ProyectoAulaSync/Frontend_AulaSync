import { Check, Copy } from "lucide-react";
import { useEffect, useState } from "react";
import { useToast } from "../hooks/useToast";

/** Etiqueta con el ID de la sala y copia en un clic. */
export default function IdSala({ id }: { id: string }) {
  const { mostrarAviso } = useToast();
  const [copiado, setCopiado] = useState(false);

  useEffect(() => {
    if (!copiado) return;
    const temporizador = window.setTimeout(() => setCopiado(false), 2000);
    return () => window.clearTimeout(temporizador);
  }, [copiado]);

  async function copiar() {
    try {
      await navigator.clipboard.writeText(id);
      setCopiado(true);
      mostrarAviso("Copiaste el ID de la sala.");
    } catch {
      mostrarAviso(`No pudimos copiar el ID. Cópialo a mano: ${id}`, "error");
    }
  }

  return (
    <button
      type="button"
      onClick={() => void copiar()}
      aria-label={`Copiar ID de la sala: ${id}`}
      title="Copiar ID de la sala"
      className="inline-flex h-8 shrink-0 items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-600 transition-colors hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700"
    >
      <span className="font-semibold">ID</span>
      <span className="font-mono">{id.length > 10 ? `${id.slice(0, 8)}…` : id}</span>
      {copiado ? (
        <Check aria-hidden="true" className="h-3.5 w-3.5 text-emerald-600" />
      ) : (
        <Copy aria-hidden="true" className="h-3.5 w-3.5" />
      )}
    </button>
  );
}
