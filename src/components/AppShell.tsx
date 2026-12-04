import React from 'react';
import { useSuno } from '../context/SunoContext';
import { ScreenId } from '../types/suno';

interface AppShellProps {
  children: React.ReactNode;
  showNav?: boolean;
  showMobileHeader?: boolean;
}

export function AppShell({ children, showNav = true, showMobileHeader = true }: AppShellProps) {
  const { screen, navigate, t, userName, lang, setLang, theme, setTheme, incomingCall, triggerIncomingCall } =
    useSuno();

  const firstName = userName.split(' ')[0] || 'Bilal';

  const navItems: Array<{ id: ScreenId; label: string; icon: string }> = [
    { id: 'home', label: t.navHome, icon: 'home' },
    { id: 'dialer', label: t.navDialer, icon: 'dialpad' },
    { id: 'call-history', label: t.navHistory, icon: 'history' },
    { id: 'memory', label: t.navMemory, icon: 'psychology' },
  ];

  return (
    <div className="min-h-screen bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface">
      <div className="max-w-6xl mx-auto md:flex md:min-h-screen">
        {/* Desktop Navigation Sidebar Rail (hidden on mobile so mobile stays exact 390px design) */}
        {showNav && (
          <aside className="hidden md:flex md:w-64 lg:w-72 md:shrink-0 md:flex-col md:justify-between border-e border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest p-6">
            <div className="flex flex-col gap-8">
              {/* Brand */}
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-md bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                    hearing
                  </span>
                </div>
                <div className="flex flex-col min-w-0">
                  <span className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface truncate">
                    {t.appName}
                  </span>
                  <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                    {firstName} · {lang === 'ur' ? 'اردو و انگریزی' : 'English & Urdu'}
                  </span>
                </div>
              </div>

              {/* Nav Links */}
              <nav aria-label="Main navigation" className="flex flex-col gap-1.5">
                {navItems.map((item) => {
                  const active = screen === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => navigate(item.id)}
                      aria-current={active ? 'page' : undefined}
                      className={`min-h-[48px] px-4 rounded-lg flex items-center gap-3 font-label text-label-lg transition-colors text-start whitespace-nowrap ${
                        active
                          ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                          : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low'
                      }`}
                    >
                      <span
                        className={`material-symbols-outlined text-[22px] ${active ? 'material-symbols-filled' : ''}`}
                        aria-hidden="true"
                      >
                        {item.icon}
                      </span>
                      <span>{item.label}</span>
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() => navigate('settings')}
                  aria-current={screen === 'settings' ? 'page' : undefined}
                  className={`min-h-[48px] px-4 rounded-lg flex items-center gap-3 font-label text-label-lg transition-colors text-start whitespace-nowrap ${
                    screen === 'settings'
                      ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                      : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low'
                  }`}
                >
                  <span
                    className={`material-symbols-outlined text-[22px] ${
                      screen === 'settings' ? 'material-symbols-filled' : ''
                    }`}
                    aria-hidden="true"
                  >
                    settings
                  </span>
                  <span>{t.navSettings}</span>
                </button>
              </nav>
            </div>

            {/* Bottom Utilities */}
            <div className="flex flex-col gap-3 pt-6 border-t border-light-outline-variant dark:border-dark-outline-variant">
              {!incomingCall.active && (
                <button
                  type="button"
                  onClick={() => {
                    triggerIncomingCall();
                    navigate('incoming');
                  }}
                  className="min-h-[44px] px-3.5 rounded-full bg-warning-container dark:bg-dark-tertiary-container text-on-warning-container dark:text-dark-on-tertiary-container border border-warning/30 dark:border-dark-tertiary/40 font-label text-label-md flex items-center justify-center gap-2 hover:opacity-90 whitespace-nowrap"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    ring_volume
                  </span>
                  <span>{t.simulateIncomingCall}</span>
                </button>
              )}

              <div className="flex items-center justify-between gap-2">
                <div
                  className="inline-flex rounded-full bg-light-surface-container dark:bg-dark-surface-container p-1 border border-light-outline-variant dark:border-dark-outline-variant"
                  role="group"
                  aria-label="Language selector"
                >
                  <button
                    type="button"
                    onClick={() => setLang('en')}
                    className={`min-h-[34px] px-3 rounded-full font-label text-label-sm whitespace-nowrap ${
                      lang === 'en'
                        ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                        : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                    }`}
                  >
                    EN
                  </button>
                  <button
                    type="button"
                    onClick={() => setLang('ur')}
                    className={`min-h-[34px] px-3 rounded-full font-label text-label-sm font-urdu whitespace-nowrap ${
                      lang === 'ur'
                        ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                        : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                    }`}
                  >
                    اردو
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}
                  aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
                  className="w-10 h-10 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-center text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container"
                >
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    {theme === 'light' ? 'dark_mode' : 'light_mode'}
                  </span>
                </button>
              </div>
            </div>
          </aside>
        )}

        {/* Main Content Column */}
        <div className="flex-1 flex flex-col justify-between max-w-[390px] md:max-w-none mx-auto w-full pb-24 md:pb-10">
          <div>
            {/* Mobile Shared App Shell Header (visible < md) */}
            {showMobileHeader && (
              <header className="md:hidden px-page-margin pt-gutter-xl pb-gutter-md flex items-center justify-between gap-gutter-sm">
                <div className="flex items-center gap-gutter-sm">
                  <div className="w-9 h-9 rounded-md bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary flex items-center justify-center">
                    <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                      hearing
                    </span>
                  </div>
                  <div className="flex flex-col">
                    <span className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface leading-tight">
                      {t.appName}
                    </span>
                    <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {firstName} · {lang === 'ur' ? 'اردو و انگریزی' : 'English & Urdu'}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-gutter-sm">
                  <button
                    type="button"
                    onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}
                    aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
                    className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container"
                  >
                    <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                      {theme === 'light' ? 'dark_mode' : 'light_mode'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('settings')}
                    aria-label={t.navSettings}
                    className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container"
                  >
                    <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                      settings
                    </span>
                  </button>
                </div>
              </header>
            )}

            <div className="md:p-8">{children}</div>
          </div>

          {/* Mobile Shared Bottom Navigation Shell */}
          {showNav && (
            <nav
              aria-label="Main navigation"
              className="md:hidden fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[390px] bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border-t border-light-outline-variant dark:border-dark-outline-variant px-gutter-sm py-gutter-sm grid grid-cols-4 gap-gutter-xs z-20"
            >
              {navItems.map((item) => {
                const active = screen === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(item.id)}
                    aria-current={active ? 'page' : undefined}
                    className={`min-h-[52px] rounded-lg flex flex-col items-center justify-center gap-1 transition-colors ${
                      active
                        ? 'text-light-primary dark:text-dark-primary bg-light-surface-container-low dark:bg-dark-surface-container-low'
                        : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low'
                    }`}
                  >
                    <span
                      className={`material-symbols-outlined text-[22px] ${active ? 'material-symbols-filled' : ''}`}
                      aria-hidden="true"
                    >
                      {item.icon}
                    </span>
                    <span className="font-label text-label-sm whitespace-nowrap">{item.label}</span>
                  </button>
                );
              })}
            </nav>
          )}
        </div>
      </div>
    </div>
  );
}
