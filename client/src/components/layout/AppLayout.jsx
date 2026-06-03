import { Outlet } from 'react-router-dom';
import SideNav from './SideNav';
import TopBar from './TopBar';
import { useUI } from '../../context/UIContext';

// Responsive shell: SideNav (3 states) + TopBar + page outlet.
// In focus mode the SideNav collapses away to reduce distraction.
export default function AppLayout({ title }) {
  const { focusMode } = useUI();
  return (
    <div className="flex h-screen overflow-hidden">
      {!focusMode && <SideNav />}
      <div className="flex-1 flex flex-col min-w-0">
        {!focusMode && <TopBar title={title} />}
        <main className="flex-1 overflow-y-auto custom-scrollbar">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
