import React from 'react';
import { LogIn, LogOut, Upload } from 'lucide-react';

export type ActiveView = 'library' | 'catalog' | 'queue' | 'studio' | 'settings';

interface TopBarProps {
  activeView: ActiveView;
  onNavigate: (view: ActiveView) => void;
  onOpenImport: () => void;
  pendingCount: number;
  userDisplayName?: string | null;
  onSignIn?: () => void;
  onSignOut?: () => void;
}

const NAV_ITEMS: { id: ActiveView; label: string }[] = [
  { id: 'library', label: 'Kutubxona' },
  { id: 'catalog', label: 'Ruscha katalog' },
  { id: 'queue', label: 'Ranglash navbati' },
  { id: 'studio', label: 'Nuqtali studiya' },
  { id: 'settings', label: 'Sozlamalar' },
];

export const TopBar: React.FC<TopBarProps> = ({
  activeView,
  onNavigate,
  onOpenImport,
  pendingCount,
  userDisplayName,
  onSignIn,
  onSignOut,
}) => {
  return (
    <header className="sticky top-0 z-40 border-b border-white/[0.08] bg-[#09090B]/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1400px] items-center justify-between gap-8 px-6">
        {/* Zone 1: Single-line brand wordmark */}
        <button
          type="button"
          onClick={() => onNavigate('library')}
          className="font-display text-xl font-bold tracking-tight text-zinc-50 transition-opacity hover:opacity-85 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 rounded-sm"
        >
          MangaNinja
        </button>

        {/* Zone 2: Clean single-line text navigation links */}
        <nav
          aria-label="Asosiy navigatsiya"
          className="hidden md:flex items-center gap-7 text-sm font-medium"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeView === item.id;
            const suffix =
              item.id === 'queue' && pendingCount > 0 ? ` (${pendingCount})` : '';
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`relative py-5 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:text-white ${
                  isActive
                    ? 'text-zinc-50'
                    : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                <span className="tabular-nums">
                  {item.label}
                  {suffix}
                </span>
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-[2px] bg-rose-600"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Auth & primary CTA action */}
        <div className="flex items-center gap-2.5 shrink-0">
          {userDisplayName ? (
            <button
              type="button"
              onClick={onSignOut}
              title={`${userDisplayName} — Chiqish`}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-white/[0.03] px-3 py-2 text-xs font-medium text-zinc-200 transition-colors hover:bg-white/[0.08] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span className="max-w-[96px] truncate">{userDisplayName.split(' ')[0]}</span>
              <LogOut className="h-3.5 w-3.5 text-zinc-400" aria-hidden="true" />
            </button>
          ) : (
            onSignIn && (
              <button
                type="button"
                onClick={onSignIn}
                title="Ranglangan sahifalarni umumiy bazaga saqlash uchun Google orqali kiring"
                className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-white/[0.12] bg-white/[0.03] px-3 py-2 text-xs font-medium text-zinc-200 transition-colors hover:bg-white/[0.08] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogIn className="h-3.5 w-3.5 text-rose-400" aria-hidden="true" />
                <span>Kirish</span>
              </button>
            )
          )}
          <button
            type="button"
            onClick={onOpenImport}
            className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-rose-500 active:bg-rose-700 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#09090B]"
          >
            <Upload className="h-4 w-4" aria-hidden="true" />
            <span>Manga qo‘shish</span>
          </button>
        </div>
      </div>

      {/* Compact mobile navigation row */}
      <nav
        aria-label="Mobil navigatsiya"
        className="flex md:hidden items-center justify-around border-t border-white/[0.06] px-2 py-2 text-xs font-medium"
      >
        {NAV_ITEMS.map((item) => {
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`px-2 py-1.5 transition-colors whitespace-nowrap shrink-0 ${
                isActive ? 'text-rose-500 font-semibold' : 'text-zinc-400'
              }`}
            >
              {item.label}
              {item.id === 'queue' && pendingCount > 0 ? ` (${pendingCount})` : ''}
            </button>
          );
        })}
      </nav>
    </header>
  );
};
