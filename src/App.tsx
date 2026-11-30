import { AppShell } from './components/AppShell';
import { SgiProvider, useSgi } from './context/SgiContext';
import { LoginView } from './views/LoginView';
import { RegistroBodegaView } from './views/RegistroBodegaView';
import { ReportesKpisView } from './views/ReportesKpisView';
import { RutasTrazabilidadView } from './views/RutasTrazabilidadView';
import { StockCamarasView } from './views/StockCamarasView';
import { TrazabilidadView } from './views/TrazabilidadView';

function SgiRouter() {
  const { currentUser, currentView } = useSgi();

  if (!currentUser || currentView === 'login') {
    return <LoginView />;
  }

  return (
    <AppShell>
      {currentView === 'registro' && <RegistroBodegaView />}
      {currentView === 'stock' && <StockCamarasView />}
      {currentView === 'rutas' && <RutasTrazabilidadView />}
      {currentView === 'trazabilidad' && <TrazabilidadView />}
      {currentView === 'reportes' && <ReportesKpisView />}
    </AppShell>
  );
}

export default function App() {
  return (
    <SgiProvider>
      <SgiRouter />
    </SgiProvider>
  );
}
