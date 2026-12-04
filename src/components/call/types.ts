export type ParticipanteLlamada = {
  uid: string;
  nombre: string;
  username: string;
  avatar: string | null;
  esAnfitrion: boolean;
  esLocal: boolean;
  audio: boolean;
  video: boolean;
  stream: MediaStream | null;
  silenciadoPorAnfitrion: boolean;
  camaraDesactivadaPorAnfitrion: boolean;
};

export function inicialesDeParticipante(nombre: string): string {
  const partes = nombre.trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return "?";
  if (partes.length === 1) return partes[0].charAt(0).toUpperCase();
  return (partes[0].charAt(0) + partes[partes.length - 1].charAt(0)).toUpperCase();
}
