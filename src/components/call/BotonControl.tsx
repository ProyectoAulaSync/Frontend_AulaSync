import type { ButtonHTMLAttributes, ReactNode } from "react";
import { clasesDeTono, type TonoControl } from "../../lib/tonosControl";

type Props = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "className"> & {
  /** Nombre accesible y texto del globo de ayuda. */
  etiqueta: string;
  tono?: TonoControl;
  /** Forma del botón; por defecto, cuadrado con bordes redondeados. */
  forma?: string;
  children: ReactNode;
};

// Botón de solo ícono de la videollamada: se usa en la barra de controles y en la ventana flotante.
export default function BotonControl({
  etiqueta,
  tono = "normal",
  forma = "h-9 w-9 rounded-xl sm:h-10 sm:w-10",
  children,
  ...resto
}: Props) {
  return (
    <span className="group/ayuda relative inline-flex">
      <button
        type="button"
        aria-label={etiqueta}
        {...resto}
        className={`relative inline-flex shrink-0 items-center justify-center border transition-colors aria-busy:cursor-progress ${forma} ${clasesDeTono(tono)}`}
      >
        {children}
      </button>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-full left-1/2 z-40 mb-2.5 hidden -translate-x-1/2 whitespace-nowrap rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-white shadow-md group-hover/ayuda:block group-has-focus-visible/ayuda:block"
      >
        {etiqueta}
      </span>
    </span>
  );
}
