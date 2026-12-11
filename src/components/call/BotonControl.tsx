import { useEffect, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { clasesDeTono, type TonoControl } from "../../lib/tonosControl";

type Props = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "className"> & {
  /** Nombre accesible y texto del globo de ayuda. */
  etiqueta: string;
  tono?: TonoControl;
  /** Forma del botón; por defecto, cuadrado con bordes redondeados. */
  forma?: string;
  /** Dónde aparece el globo de ayuda. */
  ayuda?: "arriba" | "abajo" | "abajoDerecha";
  children: ReactNode;
};

const posiciones = {
  arriba: "bottom-full left-1/2 mb-2.5 -translate-x-1/2",
  abajo: "top-full left-1/2 mt-2 -translate-x-1/2",
  abajoDerecha: "top-full right-0 mt-2",
};

// Botón de solo ícono: barra de controles, ventana flotante y encabezado de la sala en llamada.
export default function BotonControl({
  etiqueta,
  tono = "normal",
  forma = "h-9 w-9 rounded-xl sm:h-10 sm:w-10",
  ayuda = "arriba",
  children,
  ...resto
}: Props) {
  // Con el menú abierto, el globo estorbaría.
  const menuAbierto = resto["aria-expanded"] === true;
  // En pantallas táctiles no hay «pasar el mouse»: al tocar, el texto se muestra un momento.
  const [textoTactil, setTextoTactil] = useState(false);
  useEffect(() => {
    if (!textoTactil) return;
    const temporizador = window.setTimeout(() => setTextoTactil(false), 1800);
    return () => window.clearTimeout(temporizador);
  }, [textoTactil]);
  return (
    <span className="group/ayuda relative inline-flex">
      <button
        type="button"
        aria-label={etiqueta}
        {...resto}
        onPointerDown={(evento) => {
          if (evento.pointerType === "touch") setTextoTactil(true);
          resto.onPointerDown?.(evento);
        }}
        className={`relative inline-flex shrink-0 items-center justify-center border transition-colors aria-busy:cursor-progress ${forma} ${clasesDeTono(tono)}`}
      >
        {children}
      </button>
      {!menuAbierto && (
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute z-40 hidden whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-white shadow-md group-hover/ayuda:block group-has-focus-visible/ayuda:block ${textoTactil ? "!block" : ""} ${posiciones[ayuda]}`}
        >
          {etiqueta}
        </span>
      )}
    </span>
  );
}
