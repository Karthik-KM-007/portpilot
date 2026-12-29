import React, { useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { PortProvider } from '../../context/PortContext';
import { SideNav } from './SideNav';

/** Persistent frame: the menu stays, the page beside it changes. */
export const AppShell: React.FC = () => {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [pathname]);

  return (
    <PortProvider>
      <div className="min-h-dvh bg-canvas lg:flex">
        <SideNav />
        <main className="min-w-0 flex-1">
          <div key={pathname} className="page">
            <Outlet />
          </div>
        </main>
      </div>
    </PortProvider>
  );
};
