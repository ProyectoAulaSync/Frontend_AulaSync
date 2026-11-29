type MensajeChatProps = {
  /** Contenido del mensaje */
  texto: string;
  /** Nombre de quien envió el mensaje */
  nombre: string;
  /** Hora del mensaje (formato HH:MM) */
  hora: string;
  /** Indica si el mensaje es propio del usuario autenticado */
  esPropio: boolean;
};

export default function MensajeChat({ texto, nombre, hora, esPropio }: MensajeChatProps) {
  return (
    <div className={`mb-3 flex flex-col ${esPropio ? "items-end" : "items-start"}`}>
      <div className={`mb-0.5 flex items-baseline gap-1 ${esPropio ? "justify-end text-right" : "justify-start text-left"}`}>
        <span className={`text-sm font-semibold ${esPropio ? "text-ink" : "text-text-muted"}`}>
          {esPropio ? "Tú" : nombre}
        </span>
        <span className="text-sm text-text-muted">{hora}</span>
      </div>
      <p className={`max-w-[80%] rounded-lg px-3 py-2 text-sm leading-relaxed whitespace-pre-wrap break-words ${esPropio ? "bg-blue-600 text-white" : "bg-slate-100 text-slate-900"}`}>
        {texto}
      </p>
    </div>
  );
}