'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { SavedWorkGate } from '@/components/auth/SavedWorkGate';
import { isSavedWork } from '@/lib/authReturn';
import { Header } from '@/components/layout/Header';
import { Footer } from '@/components/layout/Footer';
import { API_URL } from '@/lib/env';

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isToolPage = pathname === '/tool' || pathname === '/failure';

  // Wake backend immediately on any authenticated page load
  // This fires a cheap /health ping so Render spins up while the user sees the UI
  useEffect(() => {
    fetch(`${API_URL}/health`, { method: 'GET', priority: 'low' as RequestPriority })
      .then(response => response.text()) // Finish the response stream even when the body is unused.
      .catch(() => {});
  }, []);

  return (
    <div className="flex min-h-screen flex-col">
      <Header />
      <main className="flex-1">
        {isSavedWork(pathname) ? (
          <SavedWorkGate key={pathname} investigations={pathname.startsWith('/investigations')}>
            {children}
          </SavedWorkGate>
        ) : children}
      </main>
      {!isToolPage && <Footer />}
    </div>
  );
}
