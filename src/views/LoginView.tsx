import React, { useState } from 'react';
import { useSgi } from '../context/SgiContext';
import { UserRole } from '../types/sgi';

const ROLE_OPTIONS: {
  role: UserRole;
  title: string;
  subtitle: string;
  email: string;
  icon: string;
}[] = [
  {
    role: 'bodega',
    title: 'Encargado de Bodega',
    subtitle: 'Menú 3 opciones · Flujo táctil',
    email: 'cmendez@fruticoladelvalle.cl',
    icon: 'warehouse',
  },
  {
    role: 'supervisor',
    title: 'Supervisor de Packing',
    subtitle: 'Menú 5 opciones · Cámaras y FIFO',
    email: 'vsoto@fruticoladelvalle.cl',
    icon: 'ac_unit',
  },
  {
    role: 'trazabilidad_rol',
    title: 'Encargado de Trazabilidad',
    subtitle: 'Menú 5 opciones · Rutas Bodega–Packing',
    email: 'dlagos@fruticoladelvalle.cl',
    icon: 'route',
  },
  {
    role: 'gerente',
    title: 'Gerente / Administrador',
    subtitle: 'Menú 10 opciones · Acceso Total',
    email: 'rvial@fruticoladelvalle.cl',
    icon: 'admin_panel_settings',
  },
];

export function LoginView() {
  const { loginWithRole, isOnline, toggleOnlineMode } = useSgi();
  const [selectedRole, setSelectedRole] = useState<UserRole>('bodega');
  const [email, setEmail] = useState('cmendez@fruticoladelvalle.cl');
  const [password, setPassword] = useState('••••••••••••');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleRoleChange = (role: UserRole, demoEmail: string) => {
    setSelectedRole(role);
    setEmail(demoEmail);
    setErrorMsg('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password.trim()) {
      setErrorMsg('Ingrese su usuario o correo y contraseña para continuar.');
      return;
    }
    loginWithRole(selectedRole, email);
  };

  return (
    <main className="min-h-screen grid grid-cols-1 lg:grid-cols-12">
      {/* Panel izquierdo: Tarjeta de inicio de sesión */}
      <section className="lg:col-span-7 flex flex-col justify-between p-gutter-lg md:p-gutter-xl bg-surface">
        <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm">
            <div className="w-9 h-9 rounded bg-primary text-on-primary flex items-center justify-center">
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                eco
              </span>
            </div>
            <span className="font-headline text-title-md text-primary">
              SGI · Frutícola del Valle
            </span>
          </div>

          <button
            type="button"
            onClick={toggleOnlineMode}
            role="status"
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-label text-label-md transition-colors duration-state-change ${
              isOnline
                ? 'bg-success-container text-on-success-container'
                : 'bg-warning-container text-on-warning-container'
            }`}
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              {isOnline ? 'cloud_done' : 'cloud_off'}
            </span>
            <span>
              {isOnline
                ? 'En línea · Sincronización activa'
                : 'Modo Offline · Sincronización diferida'}
            </span>
          </button>
        </div>

        <div className="w-full max-w-lg mx-auto my-gutter-lg">
          <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-xl shadow-sm flex flex-col gap-gutter-lg">
            <header className="flex flex-col gap-gutter-xs">
              <h1 className="font-headline text-headline-lg text-on-surface text-balance">
                SGI - Frutícola del Valle Ltda.
              </h1>
              <p className="font-body text-body-md text-on-surface-variant text-pretty">
                Control de Inventario y Trazabilidad en Packing · Acceso RBAC
              </p>
            </header>

            <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md">
              {/* Usuario o correo */}
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface">
                  Usuario o correo
                </span>
                <div className="relative flex items-center">
                  <span
                    className="material-symbols-outlined text-[20px] text-on-surface-variant absolute left-3 pointer-events-none"
                    aria-hidden="true"
                  >
                    person
                  </span>
                  <input
                    id="username"
                    type="text"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="usuario@fruticoladelvalle.cl"
                    className="w-full min-h-11 pl-10 pr-gutter-md py-2.5 bg-surface-container-lowest border border-outline-variant rounded font-body text-body-md text-on-surface placeholder:text-outline focus:border-primary focus:ring-2 focus:ring-primary-container focus:outline-none transition-colors duration-state-change"
                  />
                </div>
              </label>

              {/* Contraseña */}
              <div className="flex flex-col gap-gutter-xs">
                <label htmlFor="password" className="font-label text-label-md text-on-surface">
                  Contraseña
                </label>
                <div className="relative flex items-center">
                  <span
                    className="material-symbols-outlined text-[20px] text-on-surface-variant absolute left-3 pointer-events-none"
                    aria-hidden="true"
                  >
                    lock
                  </span>
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Ingrese su contraseña"
                    className="w-full min-h-11 pl-10 pr-12 py-2.5 bg-surface-container-lowest border border-outline-variant rounded font-body text-body-md text-on-surface placeholder:text-outline focus:border-primary focus:ring-2 focus:ring-primary-container focus:outline-none transition-colors duration-state-change"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label="Mostrar u ocultar contraseña"
                    className="absolute right-2 inline-flex items-center justify-center w-8 h-8 rounded text-on-surface-variant hover:text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
                  >
                    <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                      {showPassword ? 'visibility_off' : 'visibility'}
                    </span>
                  </button>
                </div>
                <div className="flex items-center gap-1.5 text-on-surface-variant pt-1">
                  <span className="material-symbols-outlined text-[16px] text-success" aria-hidden="true">
                    verified_user
                  </span>
                  <span className="font-body text-body-sm">
                    Autenticación encriptada · Protocolo HTTPS/TLS 1.3
                  </span>
                </div>
              </div>

              {/* Selector de perfil de demostración (3 botones tipo tarjeta) */}
              <fieldset className="flex flex-col gap-gutter-sm pt-gutter-xs">
                <legend className="font-label text-label-md text-on-surface mb-1">
                  Previsualizar interfaz según rol RBAC
                </legend>
                <div className="flex flex-col gap-gutter-sm">
                  {ROLE_OPTIONS.map((option) => {
                    const checked = selectedRole === option.role;
                    return (
                      <label key={option.role} className="cursor-pointer">
                        <input
                          type="radio"
                          name="rbac-role"
                          value={option.role}
                          checked={checked}
                          onChange={() => handleRoleChange(option.role, option.email)}
                          className="peer sr-only"
                        />
                        <div className="px-gutter-md py-3 rounded border border-outline-variant bg-surface-container-low flex items-center justify-between gap-gutter-sm transition-colors duration-state-change peer-checked:bg-primary-container peer-checked:border-primary peer-checked:text-on-primary-container hover:bg-surface-container">
                          <div className="flex items-center gap-gutter-sm">
                            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                              {option.icon}
                            </span>
                            <span className="font-label text-label-md">{option.title}</span>
                          </div>
                          <span className="font-body text-body-sm opacity-80">
                            {option.subtitle}
                          </span>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </fieldset>

              {errorMsg && (
                <div
                  role="alert"
                  className="p-gutter-sm rounded bg-error-container text-on-error-container font-body text-body-sm flex items-center gap-2"
                >
                  <span className="material-symbols-outlined text-[18px]">error</span>
                  <span>{errorMsg}</span>
                </div>
              )}

              {/* Botón principal */}
              <button
                type="submit"
                className="w-full mt-gutter-xs inline-flex items-center justify-center gap-gutter-sm bg-primary text-on-primary px-gutter-lg py-3.5 min-h-12 rounded font-label text-label-lg transition-colors duration-state-change ease-state-change hover:bg-secondary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <span>Iniciar Sesión</span>
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  arrow_forward
                </span>
              </button>
            </form>

            <footer className="pt-gutter-sm border-t border-outline-variant flex items-center justify-center gap-gutter-sm text-on-surface-variant">
              <span className="material-symbols-outlined text-[18px] text-success" aria-hidden="true">
                sync
              </span>
              <span className="font-body text-body-sm text-center">
                Disponibilidad 24/7 Temporada de Exportación · Modo Offline con sincronización diferida
              </span>
            </footer>
          </article>
        </div>

        <div className="text-center font-body text-body-sm text-on-surface-variant">
          SGI · Frutícola del Valle Ltda. — Planta de Packing y Almacenamiento Refrigerado
        </div>
      </section>

      {/* Panel derecho: Explicación visual de los niveles de acceso RBAC */}
      <aside className="lg:col-span-5 bg-primary text-on-primary p-gutter-xl flex flex-col justify-center gap-gutter-xl">
        <div className="max-w-md mx-auto flex flex-col gap-gutter-xl">
          <div className="flex flex-col gap-gutter-sm">
            <span className="font-label text-label-md uppercase tracking-wider text-primary-container">
              Control de Acceso RBAC (RNF-02.1)
            </span>
            <h2 className="font-display text-display-lg-mobile lg:text-display-lg text-on-primary text-balance">
              Interfaz adaptada a cada rol operativo
            </h2>
            <p className="font-body text-body-md text-primary-container text-pretty">
              Cada perfil visualiza únicamente las herramientas, menús y acciones autorizadas para su función en planta.
            </p>
          </div>

          <div className="flex flex-col gap-gutter-md">
            <div className="flex items-start gap-gutter-md p-gutter-md rounded-md bg-secondary/40 border border-primary-container/20">
              <div className="w-10 h-10 rounded bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                  qr_code_scanner
                </span>
              </div>
              <div className="flex flex-col gap-1">
                <h3 className="font-title text-title-md text-on-primary">1. Operativo de Bodega</h3>
                <p className="font-body text-body-sm text-primary-container">
                  Acceso restringido (3 módulos). Flujo táctil en 3 pasos para escaneo RFID/Código y ubicación en cámaras.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-gutter-md p-gutter-md rounded-md bg-secondary/40 border border-primary-container/20">
              <div className="w-10 h-10 rounded bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                  ac_unit
                </span>
              </div>
              <div className="flex flex-col gap-1">
                <h3 className="font-title text-title-md text-on-primary">2. Supervisión de Packing</h3>
                <p className="font-body text-body-sm text-primary-container">
                  Acceso táctico intermedio (5 módulos). Monitoreo de cámaras de frío, alertas preventivas y cola FIFO.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-gutter-md p-gutter-md rounded-md bg-secondary/40 border border-primary-container/20">
              <div className="w-10 h-10 rounded bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                  route
                </span>
              </div>
              <div className="flex flex-col gap-1">
                <h3 className="font-title text-title-md text-on-primary">
                  3. Encargado de Trazabilidad
                </h3>
                <p className="font-body text-body-sm text-primary-container">
                  Optimización de rutas en frío, coordinación directa Bodega ↔ Packing y auditoría de lotes.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-gutter-md p-gutter-md rounded-md bg-secondary/40 border border-primary-container/20">
              <div className="w-10 h-10 rounded bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                  admin_panel_settings
                </span>
              </div>
              <div className="flex flex-col gap-1">
                <h3 className="font-title text-title-md text-on-primary">4. Administración Total</h3>
                <p className="font-body text-body-sm text-primary-container">
                  Acceso completo (10 módulos). KPIs estratégicos, trazabilidad a contenedor, rutas, reportes y RBAC.
                </p>
              </div>
            </div>
          </div>
        </div>
      </aside>
    </main>
  );
}
