import type { ReactNode } from 'react';
import './AppLayout.css';

interface AppLayoutProps {
  children: ReactNode;
  fullBleed?: boolean;
}

export function AppLayout({ children, fullBleed = false }: AppLayoutProps) {
  return (
    <div className={fullBleed ? 'app-shell app-shell--full-bleed' : 'app-shell'}>
      <main className="app-main">{children}</main>
    </div>
  );
}
