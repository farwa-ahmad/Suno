import React from 'react';
import { AppShell } from '../components/AppShell';
import { useSuno } from '../context/SunoContext';
import { Contact } from '../types/suno';

export function HomeScreen() {
  const {
    t,
    navigate,
    incomingCall,
    dismissIncomingCall,
    triggerIncomingCall,
    contacts,
    callHistory,
    openCallOutcome,
    setDialNumber,
    setDialMode,
    prefillDelegateFromContact,
    loadScenarioPreset,
    pwa,
  } = useSuno();

  const quickContacts = contacts.slice(0, 3);
  const recentCalls = callHistory.slice(0, 2);

  const handleQuickContactClick = (contact: Contact) => {
    if (contact.defaultMode === 'ai') {
      prefillDelegateFromContact(contact);
    } else {
      setDialNumber(contact.phone);
      setDialMode('assisted');
      navigate('dialer');
    }
  };

  const avatarColor = (tone: Contact['avatarTone']) => {
    if (tone === 'secondary') {
      return 'bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container';
    }
    if (tone === 'tertiary') {
      return 'bg-light-tertiary-container dark:bg-dark-tertiary-container text-light-on-tertiary-container dark:text-dark-on-tertiary-container';
    }
    return 'bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container';
  };

  return (
    <AppShell>
      <main className="px-page-margin md:px-0 flex flex-col gap-gutter-xl md:grid md:grid-cols-12 md:gap-8">
        {/* Left / Primary Column */}
        <div className="md:col-span-6 flex flex-col gap-gutter-xl">
          {/* Incoming call visual alert banner (multi-signal: icon + border + text + action) */}
          {incomingCall.active ? (
            <section
              aria-label="Active incoming call alert"
              className="rounded-lg bg-warning-container dark:bg-dark-tertiary-container border-2 border-warning dark:border-dark-tertiary p-gutter-lg flex flex-col gap-gutter-md"
            >
              <div className="flex items-center justify-between gap-gutter-sm">
                <span className="inline-flex items-center gap-1.5 font-label text-label-sm text-on-warning-container dark:text-dark-on-tertiary-container">
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    ring_volume
                  </span>
                  <span>{t.incomingBannerTitle}</span>
                </span>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-mono-sm text-on-warning-container dark:text-dark-on-tertiary-container tabular-nums">
                    {t.incomingRinging}
                  </span>
                  <button
                    type="button"
                    onClick={dismissIncomingCall}
                    aria-label="Dismiss visual alert"
                    className="w-7 h-7 rounded-full inline-flex items-center justify-center text-on-warning-container dark:text-dark-on-tertiary-container hover:bg-warning/10 dark:hover:bg-dark-tertiary/15"
                  >
                    <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                      close
                    </span>
                  </button>
                </div>
              </div>
              <div className="flex items-center justify-between gap-gutter-md">
                <div className="flex flex-col">
                  <h2 className="font-title text-title-lg text-on-warning-container dark:text-dark-on-tertiary-container">
                    {incomingCall.contactName}
                  </h2>
                  <span
                    dir="ltr"
                    className="font-mono text-mono-sm text-on-warning-container dark:text-dark-on-tertiary-container tabular-nums"
                  >
                    {incomingCall.contactNumber}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('incoming')}
                  className="inline-flex items-center justify-center min-h-[48px] px-5 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg shrink-0 hover:bg-light-primary-container dark:hover:bg-dark-primary-container dark:hover:text-dark-on-primary-container"
                >
                  <span>{t.openBtn}</span>
                </button>
              </div>
            </section>
          ) : (
            <section className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg flex items-center justify-between gap-gutter-md">
              <div className="flex flex-col gap-gutter-xs">
                <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                  {t.alertsReadyTitle}
                </span>
                <span className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {t.alertsReadySub}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  triggerIncomingCall();
                  navigate('incoming');
                }}
                className="min-h-[44px] px-4 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md text-light-primary dark:text-dark-primary shrink-0 hover:bg-light-surface-container dark:hover:bg-dark-surface-container"
              >
                {t.testAlertBtn}
              </button>
            </section>
          )}

          {/* Primary Actions Grid */}
          <section aria-label="Primary actions" className="grid grid-cols-2 gap-gutter-md">
            <button
              type="button"
              onClick={() => navigate('dialer')}
              className="rounded-lg bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary p-gutter-lg flex flex-col justify-between gap-gutter-lg min-h-[120px] hover:bg-light-primary-container dark:hover:bg-dark-primary-container dark:hover:text-dark-on-primary-container text-start transition-colors"
            >
              <span className="material-symbols-outlined text-[26px]" aria-hidden="true">
                dialpad
              </span>
              <div className="flex flex-col gap-gutter-xs">
                <span className="font-title text-title-md">{t.makeACall}</span>
                <span className="font-label text-label-sm opacity-90">{t.makeACallSub}</span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => navigate('delegate')}
              className="rounded-lg bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container border border-light-secondary/25 dark:border-dark-secondary/25 p-gutter-lg flex flex-col justify-between gap-gutter-lg min-h-[120px] hover:bg-light-secondary dark:hover:bg-dark-secondary hover:text-light-on-secondary dark:hover:text-dark-on-secondary text-start transition-colors"
            >
              <span className="material-symbols-outlined text-[26px]" aria-hidden="true">
                smart_toy
              </span>
              <div className="flex flex-col gap-gutter-xs">
                <span className="font-title text-title-md">{t.delegateACall}</span>
                <span className="font-label text-label-sm">{t.delegateACallSub}</span>
              </div>
            </button>
          </section>

          {/* Interactive Demo Presets Strip (for testing all Stitch Dynamic AI Cards) */}
          <section className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
                {t.liveScenariosTitle}
              </h2>
              <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {t.liveScenariosSub}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-gutter-sm">
              <button
                type="button"
                onClick={() => loadScenarioPreset('aga_khan')}
                className="min-h-[44px] px-3 py-2 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface text-start hover:border-light-primary dark:hover:border-dark-primary hover:bg-light-surface-container dark:hover:bg-dark-surface-container flex items-center gap-2 transition-colors"
              >
                <span className="material-symbols-outlined text-[18px] text-light-primary dark:text-dark-primary" aria-hidden="true">
                  local_hospital
                </span>
                <span className="font-label text-label-md truncate">{t.scenarioAgaKhan}</span>
              </button>
              <button
                type="button"
                onClick={() => loadScenarioPreset('daraz_courier')}
                className="min-h-[44px] px-3 py-2 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface text-start hover:border-light-primary dark:hover:border-dark-primary hover:bg-light-surface-container dark:hover:bg-dark-surface-container flex items-center gap-2 transition-colors"
              >
                <span className="material-symbols-outlined text-[18px] text-light-secondary dark:text-dark-secondary" aria-hidden="true">
                  local_shipping
                </span>
                <span className="font-label text-label-md truncate">{t.scenarioDaraz}</span>
              </button>
              <button
                type="button"
                onClick={() => loadScenarioPreset('kelectric_input')}
                className="min-h-[44px] px-3 py-2 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface text-start hover:border-light-primary dark:hover:border-dark-primary hover:bg-light-surface-container dark:hover:bg-dark-surface-container flex items-center gap-2 transition-colors"
              >
                <span className="material-symbols-outlined text-[18px] text-light-tertiary dark:text-dark-tertiary" aria-hidden="true">
                  bolt
                </span>
                <span className="font-label text-label-md truncate">{t.scenarioKelectric}</span>
              </button>
              <button
                type="button"
                onClick={() => loadScenarioPreset('urdu_plumber')}
                className="min-h-[44px] px-3 py-2 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface text-start hover:border-light-primary dark:hover:border-dark-primary hover:bg-light-surface-container dark:hover:bg-dark-surface-container flex items-center gap-2 transition-colors"
              >
                <span className="material-symbols-outlined text-[18px] text-warning dark:text-dark-tertiary" aria-hidden="true">
                  translate
                </span>
                <span className="font-label text-label-md font-urdu truncate">{t.scenarioUrduPlumber}</span>
              </button>
            </div>
          </section>
        </div>

        {/* Right / Contacts & Recent Calls Column */}
        <div className="md:col-span-6 flex flex-col gap-gutter-xl">
          {/* Quick Contacts */}
          <section className="flex flex-col gap-gutter-md">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
                {t.quickContacts}
              </h2>
              <button
                type="button"
                onClick={() => navigate('memory')}
                className="font-label text-label-md text-light-primary dark:text-dark-primary hover:underline"
              >
                {t.manage}
              </button>
            </div>

            <div className="grid grid-cols-3 gap-gutter-sm">
              {quickContacts.map((contact) => (
                <button
                  key={contact.id}
                  type="button"
                  onClick={() => handleQuickContactClick(contact)}
                  className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col items-center text-center gap-gutter-sm min-h-[104px] justify-center hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low transition-colors"
                >
                  <div
                    className={`w-11 h-11 rounded-full flex items-center justify-center font-title text-title-md ${avatarColor(
                      contact.avatarTone
                    )}`}
                  >
                    {contact.initials}
                  </div>
                  <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface truncate w-full">
                    {contact.name.split(' ')[0]}
                  </span>
                </button>
              ))}
            </div>
          </section>

          {/* Recent Calls */}
          <section className="flex flex-col gap-gutter-md">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
                {t.recentCalls}
              </h2>
              <button
                type="button"
                onClick={() => navigate('call-history')}
                className="font-label text-label-md text-light-primary dark:text-dark-primary hover:underline"
              >
                {t.seeAll}
              </button>
            </div>

            <div className="flex flex-col gap-gutter-sm">
              {recentCalls.map((call) => (
                <button
                  key={call.id}
                  type="button"
                  onClick={() => openCallOutcome(call.id)}
                  className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex items-center justify-between gap-gutter-md hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low text-start transition-colors"
                >
                  <div className="flex flex-col gap-gutter-xs min-w-0">
                    <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface truncate">
                      {call.contactName}
                    </span>
                    <span className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                      {call.shortSummary}
                    </span>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-label text-label-sm shrink-0 ${
                      call.badgeVariant === 'success'
                        ? 'bg-success-container dark:bg-dark-secondary-container text-on-success-container dark:text-dark-on-secondary-container'
                        : 'bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                      {call.badgeIcon}
                    </span>
                    {call.badgeVariant === 'success' ? t.statusConfirmed : call.duration}
                  </span>
                </button>
              ))}
            </div>
          </section>

          {/* Install Suno Shortcut (not shown inside the installed app) */}
          {!pwa.isInstalled && (
            <button
              type="button"
              onClick={() => navigate('install')}
              className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex items-center justify-between gap-gutter-md hover:bg-light-surface-container dark:hover:bg-dark-surface-container text-start transition-colors"
            >
              <div className="flex items-center gap-gutter-md min-w-0">
                <span className="material-symbols-outlined text-[22px] text-light-primary dark:text-dark-primary shrink-0" aria-hidden="true">
                  install_mobile
                </span>
                <div className="flex flex-col min-w-0">
                  <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface truncate">
                    {t.homeInstallTitle}
                  </span>
                  <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                    {t.homeInstallSub}
                  </span>
                </div>
              </div>
              <span className="material-symbols-outlined text-[20px] text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0 rtl:rotate-180" aria-hidden="true">
                chevron_right
              </span>
            </button>
          )}
        </div>
      </main>
    </AppShell>
  );
}
