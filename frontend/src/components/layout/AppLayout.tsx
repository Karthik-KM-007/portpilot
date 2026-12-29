import React, { useEffect } from 'react';

interface AppLayoutProps {
  children: React.ReactNode;
  pageTitle?: string;
}

/** Sets the tab title and holds a page's content to a readable width. */
export const AppLayout: React.FC<AppLayoutProps> = ({ children, pageTitle }) => {
  useEffect(() => {
    document.title = pageTitle ? `${pageTitle} | PortPilot AI` : 'PortPilot AI';
  }, [pageTitle]);

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-6 sm:px-7 lg:py-8">{children}</div>
  );
};
