import { MoreVertical } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";

type OpcionMenu = {
  texto: string;
  onClick: () => void;
  icono?: ReactNode;
};

export default function MenuOpciones({ opciones }: { opciones: OpcionMenu[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const [abierto, setAbierto] = useState(false);
  const [posicion, setPosicion] = useState<{ top: number; left: number } | null>(null);

  const cerrar = useCallback((restaurarFoco = false) => {
    setAbierto(false);
    setPosicion(null);
    if (restaurarFoco) btnRef.current?.focus();
  }, []);

  const alternar = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    if (abierto) {
      cerrar();
      return;
    }

    const btn = btnRef.current;
    if (btn) {
      const rect = btn.getBoundingClientRect();
      setPosicion({ top: rect.bottom + 6, left: rect.right - 160 });
    }
    setAbierto(true);
  }, [abierto, cerrar]);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (ref.current && !ref.current.contains(event.target as Node)) {
        cerrar();
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") cerrar(true);
    }
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [cerrar]);

  return (
    <div ref={ref} className="relative inline-block">
      <button
        ref={btnRef}
        onClick={alternar}
        className="btn min-w-11 p-0 lg:min-w-0"
        aria-expanded={abierto}
        aria-haspopup="menu"
        aria-label="Más opciones"
      >
        <MoreVertical aria-hidden="true" className="h-5 w-5" />
      </button>
      {abierto && posicion && (
        <div
          className="fixed w-48 rounded-xl border border-border-decor bg-white shadow-[0_10px_25px_-5px_rgba(0,0,0,0.15)] py-2 z-60"
          style={{ top: `${posicion.top}px`, left: `${posicion.left}px` }}
          role="menu"
        >
          {opciones.map((opcion, i) => (
            <button
              key={i}
              role="menuitem"
              onClick={() => {
                opcion.onClick();
                cerrar(true);
              }}
              className="w-full min-h-11 flex items-center gap-2 px-4 py-2 text-sm text-ink hover:bg-surface-alt transition-colors duration-150 ease-out lg:min-h-0"
            >
              {opcion.icono && <span aria-hidden="true" className="shrink-0">{opcion.icono}</span>}
              {opcion.texto}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
