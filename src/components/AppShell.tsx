import React, { useEffect, useRef, useState } from 'react';
import { useSgi } from '../context/SgiContext';
import { AppView } from '../types/sgi';

interface AppShellProps {
  children: React.ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  const {
    currentUser,
    currentView,
    activeAnchor,
    alerts,
    routeRequests,
    isOnline,
    pendingSyncCount,
    toggleOnlineMode,
    navigateTo,
    logout,
  } = useSgi();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  useEffect(() => {
    if (mobileMenuOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [mobileMenuOpen]);

  if (!currentUser) return null;

  const urgentAlerts = alerts.filter((a) => a.severity !== 'info');
  const notificationCount = Math.max(urgentAlerts.length, 3);
  const pendingRouteRequestsCount = routeRequests.filter(
    (r) => r.status === 'Pendiente'
  ).length;

  const handleNavClick = (view: AppView, anchor?: string) => {
    navigateTo(view, anchor);
    setMobileMenuOpen(false);
    if (anchor) {
      setTimeout(() => {
        const el = document.getElementById(anchor);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }, 60);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const renderSidebarNav = () => {
    if (currentUser.role === 'bodega') {
      return (
        <>
          <nav aria-label="Menú operativo de bodega" className="flex flex-col gap-gutter-xs">
            <button
              type="button"
              onClick={() => handleNavClick('registro', 'paso-1')}
              aria-current={!activeAnchor || activeAnchor === 'paso-1' ? 'page' : undefined}
              className={`w-full text-left flex items-center gap-gutter-sm px-gutter-md py-3.5 rounded font-label text-label-lg transition-colors duration-state-change ${
                !activeAnchor || activeAnchor === 'paso-1'
                  ? 'bg-primary-container text-on-primary-container'
                  : 'text-primary-container hover:bg-secondary/50 hover:text-on-primary'
              }`}
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                qr_code_scanner
              </span>
              <span>1. Registro Ingreso / Salida</span>
            </button>

            <button
              type="button"
              onClick={() => handleNavClick('registro', 'paso-3')}
              aria-current={activeAnchor === 'paso-3' ? 'page' : undefined}
              className={`w-full text-left flex items-center gap-gutter-sm px-gutter-md py-3.5 rounded font-label text-label-lg transition-colors duration-state-change ${
                activeAnchor === 'paso-3'
                  ? 'bg-primary-container text-on-primary-container'
                  : 'text-primary-container hover:bg-secondary/50 hover:text-on-primary'
              }`}
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                shelves
              </span>
              <span>2. Ubicación en Cámaras</span>
            </button>

            <button
              type="button"
              onClick={() => handleNavClick('registro', 'alertas-bodega')}
              aria-current={activeAnchor === 'alertas-bodega' ? 'page' : undefined}
              className={`w-full text-left flex items-center gap-gutter-sm px-gutter-md py-3.5 rounded font-label text-label-lg transition-colors duration-state-change ${
                activeAnchor === 'alertas-bodega'
                  ? 'bg-primary-container text-on-primary-container'
                  : 'text-primary-container hover:bg-secondary/50 hover:text-on-primary'
              }`}
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                notification_important
              </span>
              <span>3. Alertas de Bodega</span>
            </button>
          </nav>

          <div className="p-gutter-md rounded bg-secondary/40 border border-primary-container/20 flex items-start gap-2">
            <span className="material-symbols-outlined text-[18px] text-primary-container shrink-0 mt-0.5" aria-hidden="true">
              lock
            </span>
            <span className="font-body text-body-sm text-primary-container">
              Perfil operativo RBAC: acceso limitado a captura de bodega.
            </span>
          </div>
        </>
      );
    }

    if (currentUser.role === 'supervisor') {
      return (
        <>
          <nav aria-label="Menú supervisión de planta" className="flex flex-col gap-gutter-xs">
            <button
              type="button"
              onClick={() => handleNavClick('stock', 'chambers-heading')}
              aria-current={currentView === 'stock' && activeAnchor === 'chambers-heading' ? 'page' : undefined}
              className={`w-full text-left flex items-center gap-gutter-sm px-gutter-md py-3 rounded font-label text-label-lg transition-colors duration-state-change ${
                currentView === 'stock' && activeAnchor === 'chambers-heading'
                  ? 'bg-primary-container text-on-primary-container'
                  : 'text-primary-container hover:bg-secondary/50 hover:text-on-primary'
              }`}
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                ac_unit
              </span>
              <span>Monitor Cámaras de Frío</span>
            </button>

            <button
              type="button"
              onClick={() => handleNavClick('stock', 'fifo-heading')}
              aria-current={
                currentView === 'stock' && (!activeAnchor || activeAnchor === 'fifo-heading')
                  ? 'page'
                  : undefined
              }
              className={`w-full text-left flex items-center gap-gutter-sm px-gutter-md py-3 rounded font-label text-label-lg transition-colors duration-state-change ${
                currentView === 'stock' && (!activeAnchor || activeAnchor === 'fifo-heading')
                  ? 'bg-primary-container text-on-primary-container'
                  : 'text-primary-container hover:bg-secondary/50 hover:text-on-primary'
              }`}
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                inventory_2
              </span>
              <span>Stock en Tiempo Real</span>
            </button>

            <button
              type="button"
              onClick={() => handleNavClick('stock', 'fifo-table-section')}
              aria-current={currentView === 'stock' && activeAnchor === 'fifo-table-section' ? 'page' : undefined}
              className={`w-full text-left flex items-center gap-gutter-sm px-gutter-md py-3 rounded font-label text-label-lg transition-colors duration-state-change ${
                currentView === 'stock' && activeAnchor === 'fifo-table-section'
                  ? 'bg-primary-container text-on-primary-container'
                  : 'text-primary-container hover:bg-secondary/50 hover:text-on-primary'
              }`}
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                low_priority
              </span>
              <span>Rotación FIFO y Calidad</span>
            </button>

            <button
              type="button"
              onClick={() => handleNavClick('stock', 'alerts-heading')}
              aria-current={currentView === 'stock' && activeAnchor === 'alerts-heading' ? 'page' : undefined}
              className={`w-full text-left flex items-center gap-gutter-sm px-gutter-md py-3 rounded font-label text-label-lg transition-colors duration-state-change ${
                currentView === 'stock' && activeAnchor === 'alerts-heading'
                  ? 'bg-primary-container text-on-primary-container'
                  : 'text-primary-container hover:bg-secondary/50 hover:text-on-primary'
              }`}
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                warning
              </span>
              <span>Alertas Preventivas</span>
            </button>

            <button
              type="button"
              onClick={() => handleNavClick('trazabilidad')}
              aria-current={currentView === 'trazabilidad' ? 'page' : undefined}
              className={`w-full text-left flex items-center gap-gutter-sm px-gutter-md py-3 rounded font-label text-label-lg transition-colors duration-state-change ${
                currentView === 'trazabilidad'
                  ? 'bg-primary-container text-on-primary-container'
                  : 'text-primary-container hover:bg-secondary/50 hover:text-on-primary'
              }`}
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                search
              </span>
              <span>Consulta de Lotes</span>
            </button>
          </nav>

          <div className="p-gutter-md rounded bg-secondary/40 border border-primary-container/20 flex items-start gap-2">
            <span className="material-symbols-outlined text-[18px] text-primary-container shrink-0 mt-0.5" aria-hidden="true">
              lock
            </span>
            <span className="font-body text-body-sm text-primary-container">
              Reportes Gerencia, APIs y RBAC ocultos para este rol.
            </span>
          </div>
        </>
      );
    }

    if (currentUser.role === 'trazabilidad_rol') {
      return (
        <>
          <nav aria-label="Menú de rutas y trazabilidad" className="flex flex-col gap-gutter-xs">
            <button
              type="button"
              onClick={() => handleNavClick('rutas')}
              aria-current={currentView === 'rutas' && !activeAnchor ? 'page' : undefined}
              className={`w-full text-left flex items-center gap-gutter-sm px-gutter-md py-3 rounded font-label text-label-lg transition-colors duration-state-change ${
                currentView === 'rutas' && !activeAnchor
                  ? 'bg-primary-container text-on-primary-container'
                  : 'text-primary-container hover:bg-secondary/50 hover:text-on-primary'
              }`}
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                route
              </span>
              <span>Rutas Optimizadas</span>
            </button>

            <button
              type="button"
              onClick={() => handleNavClick('rutas', 'solicitudes-bodega-section')}
              aria-current={
                currentView === 'rutas' && activeAnchor === 'solicitudes-bodega-section'
                  ? 'page'
                  : undefined
              }
              className={`w-full text-left flex items-center justify-between gap-gutter-sm px-gutter-md py-3 rounded font-label text-label-lg transition-colors duration-state-change ${
                currentView === 'rutas' && activeAnchor === 'solicitudes-bodega-section'
                  ? 'bg-primary-container text-on-primary-container'
                  : 'text-primary-container hover:bg-secondary/50 hover:text-on-primary'
              }`}
            >
              <span className="flex items-center gap-gutter-sm">
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  sync_alt
                </span>
                <span>Bodega ↔ Packing</span>
              </span>
              {pendingRouteRequestsCount > 0 && (
                <span className="inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full bg-warning text-on-warning font-label text-label-md tabular-nums">
                  {pendingRouteRequestsCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => handleNavClick('rutas', 'rutas-tabla-section')}
              aria-current={
                currentView === 'rutas' && activeAnchor === 'rutas-tabla-section'
                  ? 'page'
                  : undefined
              }
              className={`w-full text-left flex items-center gap-gutter-sm px-gutter-md py-3 rounded font-label text-label-lg transition-colors duration-state-change ${
                currentView === 'rutas' && activeAnchor === 'rutas-tabla-section'
                  ? 'bg-primary-container text-on-primary-container'
                  : 'text-primary-container hover:bg-secondary/50 hover:text-on-primary'
              }`}
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                low_priority
              </span>
              <span>Flujo y Orden FIFO</span>
            </button>

            <button
              type="button"
              onClick={() => handleNavClick('trazabilidad')}
              aria-current={currentView === 'trazabilidad' && !activeAnchor ? 'page' : undefined}
              className={`w-full text-left flex items-center gap-gutter-sm px-gutter-md py-3 rounded font-label text-label-lg transition-colors duration-state-change ${
                currentView === 'trazabilidad' && !activeAnchor
                  ? 'bg-primary-container text-on-primary-container'
                  : 'text-primary-container hover:bg-secondary/50 hover:text-on-primary'
              }`}
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                timeline
              </span>
              <span>Trazabilidad de Lote</span>
            </button>

            <button
              type="button"
              onClick={() => handleNavClick('trazabilidad', 'audit-heading')}
              aria-current={
                currentView === 'trazabilidad' && activeAnchor === 'audit-heading'
                  ? 'page'
                  : undefined
              }
              className={`w-full text-left flex items-center gap-gutter-sm px-gutter-md py-3 rounded font-label text-label-lg transition-colors duration-state-change ${
                currentView === 'trazabilidad' && activeAnchor === 'audit-heading'
                  ? 'bg-primary-container text-on-primary-container'
                  : 'text-primary-container hover:bg-secondary/50 hover:text-on-primary'
              }`}
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                fact_check
              </span>
              <span>Historial Auditoría</span>
            </button>
          </nav>

          <div className="p-gutter-md rounded bg-secondary/40 border border-primary-container/20 flex items-start gap-2">
            <span className="material-symbols-outlined text-[18px] text-primary-container shrink-0 mt-0.5" aria-hidden="true">
              lock
            </span>
            <span className="font-body text-body-sm text-primary-container">
              Perfil especialista RBAC: rutas conectadas Bodega–Packing y trazabilidad integral.
            </span>
          </div>
        </>
      );
    }

    // Gerente / Administrador: acceso total (incluye Trazabilidad y Rutas Optimizadas)
    const isGerenteItemActive = (view: AppView, anchor?: string) => {
      if (currentView !== view) return false;
      if (!anchor) return !activeAnchor;
      return activeAnchor === anchor;
    };

    return (
      <nav aria-label="Menú completo de gerencia y administración" className="flex flex-col gap-gutter-md">
        {/* Sección Gerencia */}
        <div className="flex flex-col gap-1">
          <span className="px-gutter-sm font-label text-label-md uppercase tracking-wider text-primary-container/80">
            Gerencia
          </span>
          <button
            type="button"
            onClick={() => handleNavClick('reportes')}
            aria-current={isGerenteItemActive('reportes') || isGerenteItemActive('reportes', 'kpi-heading') ? 'page' : undefined}
            className={`w-full text-left flex items-center gap-gutter-sm px-gutter-sm py-2 rounded font-label text-label-md transition-colors duration-state-change ${
              isGerenteItemActive('reportes') || isGerenteItemActive('reportes', 'kpi-heading')
                ? 'bg-primary-container text-on-primary-container'
                : 'text-primary-container hover:bg-secondary/50 hover:text-on-primary'
            }`}
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              dashboard
            </span>
            <span>Dashboard KPIs y Metas</span>
          </button>

          <button
            type="button"
            onClick={() => handleNavClick('reportes', 'controlador-total')}
            aria-current={isGerenteItemActive('reportes', 'controlador-total') ? 'page' : undefined}
            className={`w-full text-left flex items-center gap-gutter-sm px-gutter-sm py-2 rounded font-label text-label-md transition-colors duration-state-change ${
              isGerenteItemActive('reportes', 'controlador-total')
                ? 'bg-primary-container text-on-primary-container'
                : 'text-primary-container hover:bg-secondary/50 hover:text-on-primary'
            }`}
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              tune
            </span>
            <span>Controlador Total</span>
          </button>

          <button
            type="button"
            onClick={() => handleNavClick('trazabilidad')}
            aria-current={currentView === 'trazabilidad' && !activeAnchor ? 'page' : undefined}
            className={`w-full text-left flex items-center gap-gutter-sm px-gutter-sm py-2 rounded font-label text-label-md transition-colors duration-state-change ${
              currentView === 'trazabilidad' && !activeAnchor
                ? 'bg-primary-container text-on-primary-container'
                : 'text-primary-container hover:bg-secondary/50 hover:text-on-primary'
            }`}
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              timeline
            </span>
            <span>Trazabilidad Exportación</span>
          </button>

          <button
            type="button"
            onClick={() => handleNavClick('reportes', 'reports-heading')}
            aria-current={isGerenteItemActive('reportes', 'reports-heading') ? 'page' : undefined}
            className={`w-full text-left flex items-center gap-gutter-sm px-gutter-sm py-2 rounded font-label text-label-md transition-colors duration-state-change ${
              isGerenteItemActive('reportes', 'reports-heading')
                ? 'bg-primary-container text-on-primary-container'
                : 'text-primary-container hover:bg-secondary/50 hover:text-on-primary'
            }`}
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              description
            </span>
            <span>Reportes Exportables</span>
          </button>
        </div>

        {/* Sección Operación */}
        <div className="flex flex-col gap-1">
          <span className="px-gutter-sm font-label text-label-md uppercase tracking-wider text-primary-container/80">
            Operación
          </span>
          <button
            type="button"
            onClick={() => handleNavClick('stock', 'chambers-heading')}
            aria-current={currentView === 'stock' && activeAnchor !== 'fifo-heading' ? 'page' : undefined}
            className={`w-full text-left flex items-center gap-gutter-sm px-gutter-sm py-2 rounded font-label text-label-md transition-colors duration-state-change ${
              currentView === 'stock' && activeAnchor !== 'fifo-heading'
                ? 'bg-primary-container text-on-primary-container'
                : 'text-primary-container hover:bg-secondary/50 hover:text-on-primary'
            }`}
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              ac_unit
            </span>
            <span>Stock y Cámaras</span>
          </button>

          <button
            type="button"
            onClick={() => handleNavClick('stock', 'fifo-heading')}
            aria-current={currentView === 'stock' && activeAnchor === 'fifo-heading' ? 'page' : undefined}
            className={`w-full text-left flex items-center gap-gutter-sm px-gutter-sm py-2 rounded font-label text-label-md transition-colors duration-state-change ${
              currentView === 'stock' && activeAnchor === 'fifo-heading'
                ? 'bg-primary-container text-on-primary-container'
                : 'text-primary-container hover:bg-secondary/50 hover:text-on-primary'
            }`}
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              low_priority
            </span>
            <span>Rotación FIFO</span>
          </button>

          <button
            type="button"
            onClick={() => handleNavClick('registro')}
            aria-current={currentView === 'registro' ? 'page' : undefined}
            className={`w-full text-left flex items-center gap-gutter-sm px-gutter-sm py-2 rounded font-label text-label-md transition-colors duration-state-change ${
              currentView === 'registro'
                ? 'bg-primary-container text-on-primary-container'
                : 'text-primary-container hover:bg-secondary/50 hover:text-on-primary'
            }`}
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              qr_code_scanner
            </span>
            <span>Registro Bodega</span>
          </button>

          <button
            type="button"
            onClick={() => handleNavClick('rutas')}
            aria-current={currentView === 'rutas' ? 'page' : undefined}
            className={`w-full text-left flex items-center gap-gutter-sm px-gutter-sm py-2 rounded font-label text-label-md transition-colors duration-state-change ${
              currentView === 'rutas'
                ? 'bg-primary-container text-on-primary-container'
                : 'text-primary-container hover:bg-secondary/50 hover:text-on-primary'
            }`}
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              route
            </span>
            <span>Rutas Optimizadas</span>
          </button>
        </div>

        {/* Sección Administración */}
        <div className="flex flex-col gap-1">
          <span className="px-gutter-sm font-label text-label-md uppercase tracking-wider text-primary-container/80">
            Administración
          </span>
          <button
            type="button"
            onClick={() => handleNavClick('reportes', 'api-heading')}
            aria-current={isGerenteItemActive('reportes', 'api-heading') ? 'page' : undefined}
            className={`w-full text-left flex items-center gap-gutter-sm px-gutter-sm py-2 rounded font-label text-label-md transition-colors duration-state-change ${
              isGerenteItemActive('reportes', 'api-heading')
                ? 'bg-primary-container text-on-primary-container'
                : 'text-primary-container hover:bg-secondary/50 hover:text-on-primary'
            }`}
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              hub
            </span>
            <span>Integraciones API (RF-09)</span>
          </button>

          <button
            type="button"
            onClick={() => handleNavClick('reportes', 'rbac-manage-trigger')}
            aria-current={isGerenteItemActive('reportes', 'rbac-manage-trigger') ? 'page' : undefined}
            className={`w-full text-left flex items-center gap-gutter-sm px-gutter-sm py-2 rounded font-label text-label-md transition-colors duration-state-change ${
              isGerenteItemActive('reportes', 'rbac-manage-trigger')
                ? 'bg-primary-container text-on-primary-container'
                : 'text-primary-container hover:bg-secondary/50 hover:text-on-primary'
            }`}
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              manage_accounts
            </span>
            <span>Usuarios y Roles RBAC</span>
          </button>

          <button
            type="button"
            onClick={() => handleNavClick('trazabilidad', 'audit-heading')}
            aria-current={currentView === 'trazabilidad' && activeAnchor === 'audit-heading' ? 'page' : undefined}
            className={`w-full text-left flex items-center gap-gutter-sm px-gutter-sm py-2 rounded font-label text-label-md transition-colors duration-state-change ${
              currentView === 'trazabilidad' && activeAnchor === 'audit-heading'
                ? 'bg-primary-container text-on-primary-container'
                : 'text-primary-container hover:bg-secondary/50 hover:text-on-primary'
            }`}
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              fact_check
            </span>
            <span>Logs de Auditoría</span>
          </button>
        </div>
      </nav>
    );
  };

  const renderTopLeftHeader = () => {
    if (currentView === 'trazabilidad') {
      return (
        <h1 className="font-headline text-headline-md text-on-surface truncate">
          Trazabilidad Integral de Lote
        </h1>
      );
    }
    if (currentUser.role === 'gerente') {
      return (
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-warning-container text-on-warning-container border border-warning/30 font-label text-label-md truncate">
          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
            admin_panel_settings
          </span>
          <span>Rol: Gerente de Operaciones / Administrador · Acceso Total</span>
        </span>
      );
    }
    if (currentUser.role === 'supervisor') {
      return (
        <span className="px-3 py-1 rounded-full bg-primary-container text-on-primary-container font-label text-label-md truncate">
          Rol: Supervisor de Packing · Supervisión de Planta
        </span>
      );
    }
    if (currentUser.role === 'trazabilidad_rol') {
      return (
        <span className="px-3 py-1 rounded-full bg-primary-container text-on-primary-container font-label text-label-md truncate">
          Rol: Encargado de Trazabilidad · Rutas Bodega–Packing
        </span>
      );
    }
    return (
      <span className="px-3 py-1 rounded-full bg-primary-container text-on-primary-container font-label text-label-md truncate">
        Rol: Encargado de Bodega · Acceso Operativo
      </span>
    );
  };

  return (
    <div className="min-h-screen flex bg-surface">
      {/* Mobile overlay backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-30 bg-on-surface/40 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Menú lateral izquierdo */}
      <aside
        className={`w-64 shrink-0 bg-primary text-on-primary h-dvh max-h-dvh flex flex-col justify-between fixed lg:sticky top-0 left-0 z-40 self-start overflow-hidden transition-transform duration-200 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div
          className={`shrink-0 flex items-center justify-between gap-gutter-sm border-b border-primary-container/20 ${
            currentUser.role === 'gerente' ? 'p-gutter-md' : 'p-gutter-lg pb-gutter-md'
          }`}
        >
          <div className="flex items-center gap-gutter-sm">
            <div className="w-9 h-9 rounded bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                eco
              </span>
            </div>
            <div className="flex flex-col">
              <span className="font-headline text-title-md text-on-primary leading-tight">
                SGI · Frutícola
              </span>
              <span className="font-body text-body-sm text-primary-container">del Valle Ltda.</span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden inline-flex items-center justify-center w-8 h-8 rounded text-primary-container hover:bg-secondary/50"
            aria-label="Cerrar menú"
          >
            <span className="material-symbols-outlined text-[20px]">close</span>
          </button>
        </div>

        <div
          className={`flex-1 min-h-0 overflow-y-auto overscroll-contain flex flex-col ${
            currentUser.role === 'gerente' ? 'gap-gutter-md p-gutter-md' : 'gap-gutter-lg p-gutter-lg'
          }`}
        >
          {renderSidebarNav()}
        </div>

        <div
          className={`shrink-0 border-t border-primary-container/20 bg-primary ${
            currentUser.role === 'gerente' ? 'p-gutter-md' : 'p-gutter-lg'
          }`}
        >
          <button
            type="button"
            onClick={logout}
            className="w-full flex items-center gap-gutter-sm px-gutter-md py-2.5 rounded text-primary-container hover:bg-secondary/50 hover:text-on-primary font-label text-label-md transition-colors duration-state-change"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              logout
            </span>
            <span>{currentView === 'trazabilidad' ? 'Cerrar Sesión' : 'Cambiar de Rol / Salir'}</span>
          </button>
        </div>
      </aside>

      {/* Contenedor principal */}
      <div className="flex-1 min-w-0 flex flex-col bg-surface">
        {/* Barra superior común */}
        <header className="sticky top-0 z-20 bg-surface-container-lowest border-b border-outline-variant px-gutter-md lg:px-gutter-lg h-16 flex items-center justify-between gap-gutter-md">
          <div className="flex items-center gap-gutter-sm min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded border border-outline-variant text-on-surface hover:bg-surface-container-low shrink-0"
              aria-label="Abrir menú lateral"
            >
              <span className="material-symbols-outlined text-[20px]">menu</span>
            </button>
            {renderTopLeftHeader()}
          </div>

          <div className="flex items-center gap-gutter-sm md:gap-gutter-md shrink-0">
            <button
              type="button"
              onClick={toggleOnlineMode}
              title="Haga clic para simular Modo Offline / En línea con sincronización diferida"
              className={`hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full font-label text-label-md transition-colors duration-state-change ${
                isOnline
                  ? 'bg-success-container text-on-success-container hover:opacity-90'
                  : 'bg-warning-container text-on-warning-container hover:opacity-90'
              }`}
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                {isOnline
                  ? currentUser.role === 'bodega'
                    ? 'sensors'
                    : 'cloud_done'
                  : 'cloud_off'}
              </span>
              <span>
                {isOnline
                  ? currentUser.role === 'bodega'
                    ? 'Lectura RFID/Código lista · Sincronización diferida'
                    : currentView === 'trazabilidad'
                      ? 'En línea · Modo Offline listo'
                      : 'En línea · Sincronización diferida activa'
                  : `Modo Offline · ${pendingSyncCount} mov. en cola local`}
              </span>
            </button>

            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => setNotifOpen((prev) => !prev)}
                aria-label={`Alertas preventivas: ${notificationCount} notificaciones`}
                className="relative inline-flex items-center justify-center w-10 h-10 rounded bg-surface-container-lowest text-on-surface-variant border border-outline-variant hover:bg-surface-container-low hover:text-primary transition-colors duration-state-change"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  notifications
                </span>
                <span
                  aria-hidden="true"
                  className="absolute -top-1.5 -right-1.5 inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full bg-error text-on-error font-label text-label-md tabular-nums"
                >
                  {notificationCount}
                </span>
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-surface-container-lowest border border-outline-variant rounded-md shadow-lg p-gutter-md z-50 flex flex-col gap-gutter-sm">
                  <div className="flex items-center justify-between pb-gutter-xs border-b border-outline-variant">
                    <span className="font-title text-title-md text-on-surface">
                      Alertas Activas ({notificationCount})
                    </span>
                    <button
                      type="button"
                      onClick={() => setNotifOpen(false)}
                      className="text-on-surface-variant hover:text-primary"
                      aria-label="Cerrar notificaciones"
                    >
                      <span className="material-symbols-outlined text-[18px]">close</span>
                    </button>
                  </div>
                  <div className="flex flex-col gap-gutter-xs max-h-72 overflow-y-auto">
                    {alerts.map((alert) => (
                      <button
                        key={alert.id}
                        type="button"
                        onClick={() => {
                          setNotifOpen(false);
                          if (currentUser.role === 'bodega') {
                            handleNavClick('registro', 'alertas-bodega');
                          } else {
                            navigateTo('trazabilidad', undefined, alert.lotId);
                          }
                        }}
                        className={`text-left p-2.5 rounded border transition-colors ${
                          alert.severity === 'critical'
                            ? 'bg-error-container/70 border-error/20 hover:bg-error-container'
                            : alert.severity === 'warning'
                              ? 'bg-warning-container/70 border-warning/20 hover:bg-warning-container'
                              : 'bg-surface-container-low border-outline-variant hover:bg-surface-container'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-mono-sm font-semibold text-on-surface tabular-nums">
                            {alert.lotId}
                          </span>
                          <span className="font-label text-label-md text-primary">
                            {alert.badgeLabel}
                          </span>
                        </div>
                        <p className="font-body text-body-sm text-on-surface font-medium mt-0.5">
                          {alert.title}
                        </p>
                        <p className="font-body text-body-sm text-on-surface-variant">
                          {alert.subtitle}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {currentView === 'trazabilidad' && (
              <div className="hidden md:flex items-center gap-gutter-sm pl-gutter-sm border-l border-outline-variant">
                <span className="material-symbols-outlined text-[20px] text-primary" aria-hidden="true">
                  supervisor_account
                </span>
                <div className="flex flex-col">
                  <span className="font-label text-label-md text-on-surface leading-tight">
                    {currentUser.role === 'gerente'
                      ? 'Gerente / Admin'
                      : currentUser.role === 'trazabilidad_rol'
                        ? 'Enc. de Trazabilidad'
                        : 'Supervisor de Packing'}
                  </span>
                  <span className="font-body text-body-sm text-on-surface-variant leading-tight">
                    {currentUser.name}
                  </span>
                </div>
              </div>
            )}
          </div>
        </header>

        <main className="flex-1">{children}</main>
      </div>
    </div>
  );
}
