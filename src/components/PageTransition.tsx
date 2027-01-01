import { useLocation } from 'react-router-dom';
import { ReactNode } from 'react';

interface PageTransitionProps {
  children: ReactNode;
}

// The new page is rendered right away and only animates in. Delaying the swap
// with a timer could leave the previous tool on screen after navigation.
export function PageTransition({ children }: PageTransitionProps) {
  const { pathname } = useLocation();
  return (
    <div key={pathname} className="page-transition page-enter">
      {children}
    </div>
  );
}
