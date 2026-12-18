import { Link, useLocation, useNavigate } from "react-router-dom";
import { BookOpen, Copy, Plus, Users } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { firebaseAuth } from "../services/firebase";
import Boton from "../components/Boton";
import Campo from "../components/Campo";
import CargandoTarjetas from "../components/CargandoTarjetas";
import ModalBase from "../components/ModalBase";
import MenuOpciones from "../components/MenuOpciones";
import EstadoError from "../components/EstadoError";
import EstadoVacio from "../components/EstadoVacio";
import Mensaje from "../components/Mensaje";
import { useAuth } from "../hooks/useAuth";
import { usePageTitle } from "../hooks/usePageTitle";
import { useSalas } from "../hooks/useSalas";
import { useToast } from "../hooks/useToast";
import { obtenerMateria, guardarMateria } from "../lib/materias";
import { TIEMPO_MINIMO_MS } from "../lib/constantes";
import { esAnfitrion } from "../lib/salas";
import {
  obtenerSalasExternas,
  guardarSalaExterna,
  eliminarSalaExterna,
  type SalaExterna,
} from "../lib/salasExternas";
import { ApiError } from "../services/api";
import { actualizarSala, eliminarSala, unirASala } from "../services/salas";

export default function PanelPage() {
  const { perfil } = useAuth();
  return <PanelUsuario key={perfil?.uid ?? "sin-usuario"} />;
}

function PanelUsuario() {
  usePageTitle("Mis salas");
  const { perfil } = useAuth();
  const location = useLocation();
  const navegar = useNavigate();
  const uid = perfil?.uid ?? "";
  const { estado, reintentar, eliminarSalaLocalmente, actualizarSalaLocalmente } = useSalas(uid);
  const { mostrarAviso } = useToast();
  const [mostrarCarga, setMostrarCarga] = useState(false);
  const [mostrarModalUnirSala, setMostrarModalUnirSala] = useState(false);
  const [idSala, setIdSala] = useState("");
  const [uniendo, setUniendo] = useState(false);
  const [mostrarModalEditarSala, setMostrarModalEditarSala] = useState(false);
  const [salaEditandoId, setSalaEditandoId] = useState("");
  const [nombreSalaEdit, setNombreSalaEdit] = useState("");
  const [materiaSalaEdit, setMateriaSalaEdit] = useState("");
  const [guardandoSala, setGuardandoSala] = useState(false);
  const [mostrarConfirmarEliminar, setMostrarConfirmarEliminar] = useState(false);
  const [salaEliminandoId, setSalaEliminandoId] = useState("");
  const [eliminandoSala, setEliminandoSala] = useState(false);
  const [mostrarConfirmarAbandono, setMostrarConfirmarAbandono] = useState(false);
  const [salaAbandonarId, setSalaAbandonarId] = useState("");
  const [mostrarModalEntrarSala, setMostrarModalEntrarSala] = useState(false);
  const [salaEntrandoId, setSalaEntrandoId] = useState("");
  const [salaEntrandoNombre, setSalaEntrandoNombre] = useState("");
  const [errorIdSala, setErrorIdSala] = useState(false);
  const [salasExternasState, setSalasExternasState] = useState<{
    uid: string;
    salas: SalaExterna[];
  }>(() => ({ uid, salas: uid ? obtenerSalasExternas(uid) : [] }));
  const salasExternas = salasExternasState.uid === uid ? salasExternasState.salas : [];
  const cargaMostradaEn = useRef<number | null>(null);

  useEffect(() => {
    if (estado.tipo !== "cargando") return;
    const temporizador = window.setTimeout(() => {
      cargaMostradaEn.current = performance.now();
      setMostrarCarga(true);
    }, 300);
    return () => window.clearTimeout(temporizador);
  }, [estado.tipo]);

  useEffect(() => {
    if (estado.tipo === "cargando" || !mostrarCarga || cargaMostradaEn.current === null) return;
    const tiempoVisible = performance.now() - cargaMostradaEn.current;
    const restante = Math.max(0, TIEMPO_MINIMO_MS - tiempoVisible);
    const temporizador = window.setTimeout(() => {
      cargaMostradaEn.current = null;
      setMostrarCarga(false);
    }, restante);
    return () => window.clearTimeout(temporizador);
  }, [estado.tipo, mostrarCarga]);

  function refrescarSalasExternas(uidUsuario: string) {
    setSalasExternasState({
      uid: uidUsuario,
      salas: obtenerSalasExternas(uidUsuario),
    });
  }

  function reintentarSalas() {
    setMostrarCarga(false);
    cargaMostradaEn.current = null;
    reintentar();
  }

  async function copiarId(salaId: string) {
    try {
      await navigator.clipboard.writeText(salaId);
      mostrarAviso("ID copiado", "exito");
    } catch {
      mostrarAviso("No se pudo copiar el ID", "info");
    }
  }

  const perfilIncompleto =
    estado.tipo === "error" &&
    estado.error instanceof ApiError &&
    estado.error.status === 403 &&
    estado.error.code === "PROFILE_INCOMPLETE";
  const guardarNombreSala = async () => {
    if (!perfil || !nombreSalaEdit.trim() || !salaEditandoId || guardandoSala) return;
    setGuardandoSala(true);
    try {
      const salaActualizada = await actualizarSala(salaEditandoId, nombreSalaEdit.trim());
      actualizarSalaLocalmente(salaActualizada.id, salaActualizada.nombre);
      if (materiaSalaEdit.trim()) {
        guardarMateria(perfil.uid, salaEditandoId, materiaSalaEdit.trim());
      }
      setMostrarModalEditarSala(false);
      setSalaEditandoId("");
      setNombreSalaEdit("");
      setMateriaSalaEdit("");
      mostrarAviso("Sala actualizada");
    } catch {
      mostrarAviso("No se pudo actualizar la sala. Inténtalo de nuevo.", "error");
    } finally {
      setGuardandoSala(false);
    }
  };

  const eliminarSalaConfirmada = async () => {
    if (!salaEliminandoId || eliminandoSala) return;
    setEliminandoSala(true);
    try {
      await eliminarSala(salaEliminandoId);
      eliminarSalaLocalmente(salaEliminandoId);
      setMostrarConfirmarEliminar(false);
      setSalaEliminandoId("");
      mostrarAviso("Sala eliminada");
    } catch {
      mostrarAviso("No se pudo eliminar la sala. Inténtalo de nuevo.", "error");
    } finally {
      setEliminandoSala(false);
    }
  };

  const quitarSalaExterna = (salaId: string) => {
    if (!uid) return;
    eliminarSalaExterna(salaId, uid);
    refrescarSalasExternas(uid);
  };

  const abandonarSalaConfirmada = () => {
    if (!salaAbandonarId) return;
    quitarSalaExterna(salaAbandonarId);
    setMostrarConfirmarAbandono(false);
    setSalaAbandonarId("");
    mostrarAviso("Sala abandonada");
  };

  const confirmarEntrarSala = () => {
    setMostrarModalEntrarSala(false);
    if (salaEntrandoId) {
      navegar(`/salas/${encodeURIComponent(salaEntrandoId)}`);
    }
  };

  return (
    <main className="page-container">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1">
          <h1 className="text-primary">Mis salas</h1>
          <p className="mt-2 text-text-muted">
            Administre sus espacios colaborativos o acceda a salas de estudio en curso.
          </p>
        </div>
        {uid && (
          <div
            role="group"
            aria-label="Acciones de salas"
            className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:items-center sm:gap-0"
          >
            <Boton
              variante="neutral"
              onClick={() => {
                setIdSala("");
                setMostrarModalUnirSala(true);
              }}
            >
              Unirme con un ID
            </Boton>
            <Link
              to="/salas/nueva"
              state={{ backgroundLocation: location }}
              className="btn btn-primary w-full shrink-0 whitespace-nowrap sm:w-auto"
            >
              <Plus aria-hidden="true" className="h-5 w-5" />
              Crear sala
            </Link>
          </div>
        )}
      </header>

      <div className="mt-8">
        {estado.tipo === "listo" && (
          <p className="mb-5 font-heading font-semibold" aria-live="polite">
            {estado.salas.length + salasExternas.length === 1 ? `${estado.salas.length + salasExternas.length} sala` : `${estado.salas.length + salasExternas.length} salas`}
          </p>
        )}

        {mostrarCarga && (
          <CargandoTarjetas cantidad={6} texto="Cargando tus salas…" />
        )}

        {estado.tipo === "error" && !mostrarCarga && perfilIncompleto && (
          <Mensaje tipo="error" titulo="Completa tu perfil para ver tus salas">
            Termina de configurar tu perfil y vuelve a intentarlo.
          </Mensaje>
        )}

        {estado.tipo === "error" && !mostrarCarga && !perfilIncompleto && (
          <EstadoError
            titulo="No pudimos cargar tus salas"
            texto="Revisa tu conexión e inténtalo de nuevo."
            onReintentar={reintentarSalas}
          />
        )}

        {estado.tipo === "listo" && !mostrarCarga && estado.salas.length === 0 && salasExternas.length === 0 && (
          <EstadoVacio
            icono={<Users className="h-10 w-10 text-primary" />}
            titulo="Aún no tienes salas"
            texto="Crea tu primera sala o únete a una con un ID."
          />
        )}

        {estado.tipo === "listo" && !mostrarCarga && estado.salas.length > 0 && (
          <ul className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
            {estado.salas.map((sala) => {
              const materia = perfil ? obtenerMateria(perfil.uid, sala.id) : null;
              const esPropietario = perfil ? esAnfitrion(sala, perfil.uid) : false;

              return (
                <li
                  key={sala.id}
                  className="relative flex flex-col rounded-2xl border border-border-decor bg-white shadow-sm p-6 hover:shadow-md transition-shadow duration-200 ease-out"
                >
                  <div className="flex justify-between items-start mb-4">
                    <div className="flex items-center gap-2">
                      <div className="flex-shrink-0 h-10 w-10 rounded-lg bg-primary flex items-center justify-center text-white">
                        <BookOpen className="h-5 w-5" />
                      </div>
                      <div>
                        <p className="text-xs font-semibold text-primary uppercase tracking-wide">{materia ?? "Sin asignar"}</p>
                        <h2 className="text-xl font-bold text-ink break-words">{sala.nombre}</h2>
                      </div>
                    </div>
                    <MenuOpciones
                      opciones={esPropietario
                        ? [
                            {
                              texto: "Editar sala",
                              onClick: () => {
                                if (!perfil) return;
                                setSalaEditandoId(sala.id);
                                setNombreSalaEdit(sala.nombre);
                                setMateriaSalaEdit(obtenerMateria(perfil.uid, sala.id) ?? "");
                                setMostrarModalEditarSala(true);
                              },
                            },
                            {
                              texto: "Eliminar sala",
                              onClick: () => {
                                setSalaEliminandoId(sala.id);
                                setMostrarConfirmarEliminar(true);
                              },
                            },
                          ]
                        : []}
                    />
                  </div>

                  <div className="h-[1px] w-full bg-border-decor mb-4" />

                  <p className="mt-3 break-all flex items-center gap-2 text-sm text-text-muted">
                    <span>ID:</span>
                    <span className="flex-shrink-0 truncate max-w-[120px]">{sala.id}</span>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        void copiarId(sala.id);
                      }}
                      className="btn min-w-11 p-0 ml-1 hover:bg-surface-alt lg:min-w-0"
                      aria-label="Copiar ID"
                    >
                      <Copy className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </p>

                  <div className="mt-auto pt-6 flex items-center gap-3">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setSalaEntrandoId(sala.id);
                        setSalaEntrandoNombre(sala.nombre);
                        setMostrarModalEntrarSala(true);
                      }}
                      className="btn-entrar-sala min-h-11 lg:min-h-9"
                    >
                      Entrar
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        {/* Salas externas (unidas con un ID) */}
        {salasExternas.length > 0 && (
          <div className="mt-8">
            <h2 className="text-lg font-semibold text-ink mb-4">Salas a las que te has unido</h2>
            <ul className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
              {salasExternas.map((sala) => {
                const materia = perfil ? obtenerMateria(perfil.uid, sala.id) : null;
                return (
                  <li
                    key={sala.id}
                    className="relative flex flex-col rounded-2xl border border-border-decor bg-white shadow-sm p-6 hover:shadow-md transition-shadow duration-200 ease-out"
                  >
                    <div className="flex justify-between items-start mb-4">
                      <div className="flex items-center gap-2">
                        <div className="flex-shrink-0 h-10 w-10 rounded-lg bg-primary flex items-center justify-center text-white">
                          <BookOpen className="h-5 w-5" />
                        </div>
                        <div>
                          <p className="text-xs font-semibold text-primary uppercase tracking-wide">{materia ?? "Sin asignar"}</p>
                          <h2 className="text-xl font-bold text-ink break-words">{sala.nombre}</h2>
                        </div>
                      </div>
                      <MenuOpciones
                        opciones={[
                          {
                            texto: "Abandonar sala",
                            onClick: () => {
                              setSalaAbandonarId(sala.id);
                              setMostrarConfirmarAbandono(true);
                            },
                          },
                        ]}
                      />
                    </div>

                    <div className="h-[1px] w-full bg-border-decor mb-4" />

                    <p className="mt-3 break-all flex items-center gap-2 text-sm text-text-muted">
                      <span>ID:</span>
                      <span className="flex-shrink-0 truncate max-w-[120px]">{sala.id}</span>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          void copiarId(sala.id);
                        }}
                        className="btn min-w-11 p-0 ml-1 hover:bg-surface-alt lg:min-w-0"
                        aria-label="Copiar ID"
                      >
                        <Copy className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </p>

                    <div className="mt-auto pt-6 flex items-center gap-3">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setSalaEntrandoId(sala.id);
                          setSalaEntrandoNombre(sala.nombre);
                          setMostrarModalEntrarSala(true);
                        }}
                        className="btn-entrar-sala min-h-11 lg:min-h-9"
                      >
                        Entrar
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>

      <ModalBase
        abierto={mostrarModalUnirSala}
        titulo="Unirse con un ID"
        descripcion="Ingresa el ID de la sala a la que deseas unirte."
        claseOverlay="bg-black/40 backdrop-blur-sm"
        claseTitulo="text-lg font-semibold text-ink"
        claseDescripcion="mb-6 text-sm text-text-muted"
        mostrarCerrar
        cerrarEnTitulo
        cerrarAlHacerClicFuera={false}
        pantallaCompletaMovil
        selectorFocoInicial="#unir-sala-id"
        onCerrar={() => setMostrarModalUnirSala(false)}
      >
        <Campo
          id="unir-sala-id"
          etiqueta="ID de la sala"
          obligatorio
          value={idSala}
          onChange={(e) => {
            setIdSala(e.target.value.trim());
            setErrorIdSala(false);
          }}
          placeholder="Introduce ID aquí"
          error={errorIdSala ? "Ingresa un ID válido." : null}
        />
        <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
          <Boton
            data-modal-cancel
            variante="neutral"
            onClick={() => setMostrarModalUnirSala(false)}
          >
            Cancelar
          </Boton>
          <Boton
            variante="primary"
            disabled={idSala.length === 0 || uniendo}
            cargando={uniendo}
            textoCargando="Uniendo…"
            onClick={async () => {
              if (!uid || idSala.length === 0) {
                setErrorIdSala(true);
                return;
              }
              setUniendo(true);
              try {
                await unirASala(idSala);
                setErrorIdSala(false);
                // Guardar como sala externa para poder unirse de nuevo más tarde
                try {
                  const respuesta = await fetch(
                    `${import.meta.env.VITE_API_URL ?? ""}/api/rooms/${encodeURIComponent(idSala)}`,
                    {
                      headers: {
                        Authorization: `Bearer ${(await firebaseAuth.currentUser?.getIdToken()) ?? ""}`,
                      },
                    }
                  );
                  if (respuesta.ok) {
                    const datos = await respuesta.json();
                    guardarSalaExterna(uid, {
                      id: datos.id,
                      nombre: datos.nombre,
                      anfitrionId: datos.anfitriónId,
                    });
                    refrescarSalasExternas(uid);
                  }
                } catch {
                  // Si no se puede obtener el nombre, guardar con el ID como nombre
                  guardarSalaExterna(uid, {
                    id: idSala,
                    nombre: idSala,
                    anfitrionId: idSala,
                  });
                  refrescarSalasExternas(uid);
                }
                navegar(`/salas/${encodeURIComponent(idSala)}`);
              } catch {
                setErrorIdSala(true);
              } finally {
                setUniendo(false);
              }
            }}
          >
            Unirme
          </Boton>
        </div>
      </ModalBase>

      <ModalBase
        abierto={mostrarModalEditarSala}
        titulo="Editar sala"
        descripcion="Cambia el nombre y la materia o tema principal de la sala."
        claseOverlay="bg-black/40 backdrop-blur-sm"
        claseTitulo="text-lg font-semibold text-ink"
        claseDescripcion="mb-6 text-sm text-text-muted"
        mostrarCerrar
        cerrarEnTitulo
        cerrarAlHacerClicFuera={false}
        pantallaCompletaMovil
        selectorFocoInicial="#editar-sala-nombre"
        onCerrar={() => setMostrarModalEditarSala(false)}
      >
        <Campo
          id="editar-sala-nombre"
          etiqueta="Nombre de la sala"
          obligatorio
          value={nombreSalaEdit}
          onChange={(e) => setNombreSalaEdit(e.target.value)}
          placeholder="Nombre de la sala"
        />
        <Campo
          id="editar-sala-materia"
          etiqueta="Materia o tema principal"
          obligatorio={false}
          value={materiaSalaEdit}
          onChange={(e) => setMateriaSalaEdit(e.target.value)}
          placeholder="Ej: Matemáticas, Física, Programación"
        />
        <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
          <Boton
            data-modal-cancel
            variante="neutral"
            onClick={() => setMostrarModalEditarSala(false)}
          >
            Cancelar
          </Boton>
          <Boton
            variante="primary"
            disabled={!nombreSalaEdit.trim() || guardandoSala}
            cargando={guardandoSala}
            textoCargando="Guardando…"
            onClick={guardarNombreSala}
          >
            Guardar cambios
          </Boton>
        </div>
      </ModalBase>

      <ModalBase
        abierto={mostrarConfirmarAbandono}
        titulo="Abandonar sala"
        descripcion="La sala se quitará de tu lista. Podrás volver a unirte si tienes su ID."
        claseOverlay="bg-black/40 backdrop-blur-sm"
        claseTitulo="text-lg font-semibold text-ink"
        claseDescripcion="mb-6 text-sm text-text-muted"
        rol="alertdialog"
        mostrarCerrar
        cerrarEnTitulo
        cerrarAlHacerClicFuera={false}
        pantallaCompletaMovil
        selectorFocoInicial="[data-modal-cancel]"
        onCerrar={() => setMostrarConfirmarAbandono(false)}
      >
        <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
          <Boton
            data-modal-cancel
            variante="neutral"
            onClick={() => {
              setMostrarConfirmarAbandono(false);
              setSalaAbandonarId("");
            }}
          >
            Cancelar
          </Boton>
          <Boton variante="danger" onClick={abandonarSalaConfirmada}>
            Abandonar sala
          </Boton>
        </div>
      </ModalBase>

      <ModalBase
        abierto={mostrarConfirmarEliminar}
        titulo="Eliminar sala"
        descripcion="¿Estás seguro de que quieres eliminar esta sala? Esta acción no se puede deshacer."
        claseOverlay="bg-black/40 backdrop-blur-sm"
        claseTitulo="text-lg font-semibold text-ink"
        claseDescripcion="mb-6 text-sm text-text-muted"
        rol="alertdialog"
        mostrarCerrar
        cerrarEnTitulo
        cerrarAlHacerClicFuera={false}
        pantallaCompletaMovil
        selectorFocoInicial="[data-modal-cancel]"
        onCerrar={() => setMostrarConfirmarEliminar(false)}
      >
        <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
          <Boton
            data-modal-cancel
            variante="neutral"
            onClick={() => setMostrarConfirmarEliminar(false)}
          >
            Cancelar
          </Boton>
          <Boton
            variante="danger"
            cargando={eliminandoSala}
            textoCargando="Eliminando…"
            onClick={eliminarSalaConfirmada}
          >
            Eliminar sala
          </Boton>
        </div>
      </ModalBase>

      <ModalBase
        abierto={mostrarModalEntrarSala}
        titulo="Entrar a la sala"
        descripcion={
          <>
            Vas a entrar a la sala{" "}
            <span className="font-semibold text-ink">{salaEntrandoNombre}</span>
          </>
        }
        claseOverlay="bg-black/40 backdrop-blur-sm"
        claseTitulo="text-lg font-semibold text-ink"
        claseDescripcion="mb-6 text-sm text-text-muted"
        mostrarCerrar
        cerrarEnTitulo
        cerrarAlHacerClicFuera={false}
        pantallaCompletaMovil
        selectorFocoInicial="[data-modal-cancel]"
        onCerrar={() => setMostrarModalEntrarSala(false)}
      >
        <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
          <Boton
            data-modal-cancel
            variante="neutral"
            onClick={() => setMostrarModalEntrarSala(false)}
          >
            Cancelar
          </Boton>
          <Boton variante="primary" onClick={confirmarEntrarSala}>
            Entrar
          </Boton>
        </div>
      </ModalBase>
    </main>
  );
}
