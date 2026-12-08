'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { useApp } from '@/lib/app/AppProvider';

const TABS: [string, string][] = [['/present', 'Present'], ['/edit', 'Script'], ['/details', 'Details']];

/** The frame every page shares: the brand, the deck's pages once one is loaded, and a few actions. */
export function Page({ actions, children }: { actions?: ReactNode; children: ReactNode }) {
  const app = useApp();
  const path = usePathname();
  const hasDeck = app.slides.length > 0;
  return (
    <div className="shell">
      <header className="topbar">
        <Link className="brand" href={app.ready ? '/present' : '/'}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="brand-logo" src="/agora-logo.png" alt="Agora" width={332} height={114} />
          <span className="brand-name"><b>Slide Narrator</b><small>Live AI presenter</small></span>
        </Link>
        {(hasDeck || actions) && (
          <nav className="nav">
            {hasDeck && TABS.map(([href, label]) => (
              <Link key={href} className="btn ghost" href={href} aria-current={path === href ? 'page' : undefined}>{label}</Link>
            ))}
            {actions}
          </nav>
        )}
      </header>
      {children}
    </div>
  );
}
