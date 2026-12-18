import { BookOpen, LogOut, PanelLeftClose, PanelLeftOpen, UserRound, Users, Video } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import Avatar from "./Avatar";
import { useAuth } from "../hooks/useAuth";
import { useCall } from "../hooks/useCall";
import { useToast } from "../hooks/useToast";
import { cerrarSesion } from "../services/auth";
import { desconectar } from "../services/realtime";
import Boton from "./Boton";
import {
  guardarPreferenciaMenuContraido,
  leerPreferenciaMenuContraido,
} from "../lib/almacenamiento";

const ENLACES_NAVEGACION = [
  { to: "/panel", etiqueta: "Mis salas", etiquetaMovil: "Salas", Icono: Users, IconoLateral: Video },
  { to: "/perfil", etiqueta: "Mi perfil", etiquetaMovil: "Perfil", Icono: UserRound, IconoLateral: UserRound },
];

const enlaceLateral = (contraido: boolean) =>
  ({ isActive }: { isActive: boolean }) =>
    `flex min-h-12 items-center gap-3 rounded-lg font-heading font-semibold no-underline transition-colors ${
      contraido ? "justify-center" : "px-3"
    } ${isActive ? "bg-primary-tint text-primary" : "text-text-muted hover:bg-surface-alt hover:text-ink"}`;

const BOTON_ICONO =
  "flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-text-muted transition-colors hover:bg-surface-alt hover:text-ink";

export default function Layout() {
  const { estado, perfil } = useAuth();
  const { inCall, isJoining, leaveCall } = useCall();
  const navegar = useNavigate();
  const location = useLocation();
  const { mostrarAviso } = useToast();
  const esVistaSala = location.pathname.startsWith("/salas/") && location.pathname !== "/salas/nueva";
  const esPantallaPrincipal = location.pathname === "/panel" || location.pathname === "/perfil";
  const conSesion = estado === "con-sesion" && perfil !== null;
  const perfilCompleto = conSesion && perfil.profileComplete;
  const [menuContraido, setMenuContraido] = useState(leerPreferenciaMenuContraido);
  const uidAnterior = useRef<string | null>(perfil?.uid ?? null);
  const textoAlternar = menuContraido ? "Expandir menú" : "Contraer menú";

  useEffect(() => {
    const uidActual = perfil?.uid ?? null;
    if (uidAnterior.current && uidAnterior.current !== uidActual) {
      leaveCall();
      desconectar();
    }
    uidAnterior.current = uidActual;
  }, [leaveCall, perfil?.uid]);

  function alternarMenu() {
    const siguiente = !menuContraido;
    setMenuContraido(siguiente);
    guardarPreferenciaMenuContraido(siguiente);
  }

  function salir() {
    if (inCall || isJoining) {
      leaveCall();
      desconectar();
    }
    // Cerrar sesión lleva al inicio. Se navega primero para que la ruta protegida no mande a «Iniciar sesión».
    navegar("/");
    void cerrarSesion();
    mostrarAviso("Cerraste sesión.");
  }

  const enlaceSaltar = (
    <a
      href="#contenido"
      className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-3"
    >
      Saltar al contenido
    </a>
  );

  if (perfilCompleto && perfil) {
    return (
      <div className={`${esVistaSala ? "h-screen overflow-hidden" : "min-h-screen"} bg-surface`}>
        {enlaceSaltar}

        {!esVistaSala && (
          <header className="flex min-h-14 items-center justify-between border-b border-border-decor bg-white px-4 py-2 lg:hidden">
            <Link to="/panel" className="flex min-h-11 items-center gap-2 font-heading text-lg font-semibold text-ink no-underline">
              <BookOpen aria-hidden="true" className="h-6 w-6 text-primary" />
              AulaSync
            </Link>
            <div className="flex min-w-0 items-center gap-2">
              <NavLink
                to="/perfil"
                aria-label={`Ver mi perfil: ${perfil.nombres} ${perfil.apellidos}`}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full"
              >
                <Avatar avatar={perfil.avatar} nombres={perfil.nombres} apellidos={perfil.apellidos} tamano={40} />
              </NavLink>
              <Boton variante="neutral" onClick={salir} icono={<LogOut aria-hidden="true" className="h-4 w-4" />}>
                Cerrar sesión
              </Boton>
            </div>
          </header>
        )}

        <aside
          className={`fixed inset-y-0 left-0 z-30 hidden flex-col border-r border-border-decor bg-white py-4 transition-[width] lg:flex ${
            menuContraido ? "w-20 px-3" : "w-64 px-4"
          }`}
        >
          {/* Contraído, el botón va debajo del logo para no montarse sobre él. */}
          <div className={`flex items-center gap-2 ${menuContraido ? "flex-col" : "justify-between"}`}>
            <Link
              to="/panel"
              aria-label="AulaSync"
              className="flex min-h-11 min-w-0 items-center gap-2.5 font-heading text-xl font-bold text-ink no-underline"
            >
              <BookOpen aria-hidden="true" className="h-7 w-7 shrink-0 text-primary" />
              {!menuContraido && <span>AulaSync</span>}
            </Link>
            <button
              type="button"
              onClick={alternarMenu}
              aria-label={textoAlternar}
              aria-expanded={!menuContraido}
              title={textoAlternar}
              className={BOTON_ICONO}
            >
              {menuContraido ? (
                <PanelLeftOpen aria-hidden="true" className="h-5 w-5" />
              ) : (
                <PanelLeftClose aria-hidden="true" className="h-5 w-5" />
              )}
            </button>
          </div>

          <nav aria-label="Menú principal" className="mt-6">
            {!menuContraido && (
              <p className="mb-3 px-3 text-xs font-bold tracking-wider text-text-muted">MENÚ PRINCIPAL</p>
            )}
            <ul className="space-y-1">
              {ENLACES_NAVEGACION.map(({ to, etiqueta, IconoLateral }) => (
                <li key={to}>
                  <NavLink
                    to={to}
                    className={enlaceLateral(menuContraido)}
                    aria-label={etiqueta}
                    title={menuContraido ? etiqueta : undefined}
                  >
                    <IconoLateral aria-hidden="true" className="h-5 w-5 shrink-0" />
                    {!menuContraido && etiqueta}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>

          <div className={`mt-auto flex items-center gap-1 border-t border-border-decor pt-4 ${menuContraido ? "flex-col" : ""}`}>
            <NavLink
              to="/perfil"
              aria-label={`Ver mi perfil: ${perfil.nombres} ${perfil.apellidos}`}
              title={`${perfil.nombres} ${perfil.apellidos}`}
              className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg p-1 text-ink no-underline hover:bg-surface-alt"
            >
              <Avatar avatar={perfil.avatar} nombres={perfil.nombres} apellidos={perfil.apellidos} tamano={40} />
              {!menuContraido && (
                <span className="min-w-0">
                  <span className="block truncate font-heading text-sm font-semibold">{perfil.nombres} {perfil.apellidos}</span>
                  <span className="block truncate text-xs text-text-muted">@{perfil.username}</span>
                </span>
              )}
            </NavLink>
            <button type="button" onClick={salir} aria-label="Cerrar sesión" title="Cerrar sesión" className={BOTON_ICONO}>
              <LogOut aria-hidden="true" className="h-5 w-5" />
            </button>
          </div>
        </aside>

        <main
          id="contenido"
          tabIndex={-1}
          className={`${esVistaSala ? "h-screen overflow-hidden" : "min-h-screen"} ${
            esPantallaPrincipal ? "pb-[calc(5rem+env(safe-area-inset-bottom))] lg:pb-0" : ""
          } ${
            menuContraido ? "lg:ml-20" : "lg:ml-64"
          }`}
        >
          <Outlet />
        </main>

        {esPantallaPrincipal && (
          <nav
            aria-label="Navegación móvil"
            className="fixed inset-x-0 bottom-0 z-40 border-t border-border-decor bg-white pb-[env(safe-area-inset-bottom)] shadow-lg lg:hidden"
          >
            <div className="grid grid-cols-2 gap-2 p-2">
              {ENLACES_NAVEGACION.map(({ to, etiquetaMovil, Icono }) => (
                <NavLink
                  key={to}
                  to={to}
                  className={({ isActive }) =>
                    `flex min-h-14 min-w-0 flex-col items-center justify-center gap-0.5 rounded-lg px-2 font-heading text-sm font-semibold no-underline transition-colors ${
                      isActive ? "bg-primary-tint text-primary" : "text-text-muted hover:bg-surface-alt"
                    }`
                  }
                >
                  <Icono aria-hidden="true" className="h-5 w-5" />
                  <span>{etiquetaMovil}</span>
                </NavLink>
              ))}
            </div>
          </nav>
        )}
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col">
      {/* Primer elemento enfocable: salta cabecera y navegación (WCAG 2.4.1) */}
      {enlaceSaltar}

      <header className="border-b border-border-decor bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-3">
          {/* Con sesión el logo lleva al Panel; sin sesión, al inicio. */}
          <Link
            to={perfilCompleto ? "/panel" : "/"}
            className="flex min-h-11 items-center gap-2 font-heading text-lg font-semibold text-ink no-underline"
          >
            <BookOpen aria-hidden="true" className="h-6 w-6" />
            AulaSync
          </Link>

          {conSesion ? (
            <nav aria-label="Principal" className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <Boton variante="neutral" onClick={salir} icono={<LogOut aria-hidden="true" className="h-4 w-4" />}>
                Cerrar sesión
              </Boton>
            </nav>
          ) : (
            <nav aria-label="Principal" className="flex flex-wrap items-center gap-4">
              <Link to="/ingreso" className="inline-flex min-h-11 items-center font-heading font-semibold">
                Iniciar sesión
              </Link>
              <Link to="/registro" className="btn btn-secondary">
                Crear cuenta
              </Link>
            </nav>
          )}
        </div>
      </header>

      <main id="contenido" tabIndex={-1} className="flex-1">
        <Outlet />
      </main>

      <footer className="border-t border-border-decor bg-primary-tint">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-6 text-sm text-text-muted">
          <p>© 2026 AulaSync. Todos los derechos reservados.</p>
          <nav aria-label="Información legal y ayuda">
            <ul className="flex flex-wrap gap-x-6 gap-y-2">
              <li>
                <Link to="/accesibilidad" className="inline-flex min-h-11 items-center lg:inline lg:min-h-0">
                  Accesibilidad
                </Link>
              </li>
              <li>
                <Link to="/ayuda" className="inline-flex min-h-11 items-center lg:inline lg:min-h-0">
                  Centro de ayuda
                </Link>
              </li>
            </ul>
          </nav>
        </div>
      </footer>

    </div>
  );
}
