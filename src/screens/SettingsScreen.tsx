import React, { useState } from 'react';
import { AppShell } from '../components/AppShell';
import { useSuno } from '../context/SunoContext';

export function SettingsScreen() {
  const { goBack, navigate, t, lang, setLang, theme, setTheme, settings, updateSettings, resetAllData, enableAlerts, testAlerts, pwa } = useSuno();
  const [testResult, setTestResult] = React.useState<'idle' | 'testing' | 'sent' | 'no-push'>('idle');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const personas = [
    { value: 'Zaid (Calm, Urdu/Eng)', label: lang === 'ur' ? 'زید (پُرسکون، اردو سے آغاز)' : 'Zaid (Calm, starts in Urdu)' },
    { value: 'Ayesha (Warm, Urdu/Eng)', label: lang === 'ur' ? 'عائشہ (نرم لہجہ، اردو سے آغاز)' : 'Ayesha (Warm, starts in Urdu)' },
    { value: 'Tariq (Clear, English)', label: lang === 'ur' ? 'طارق (واضح، انگریزی سے آغاز)' : 'Tariq (Clear, starts in English)' },
    { value: 'Sana (Clear, English)', label: lang === 'ur' ? 'ثنا (واضح، انگریزی سے آغاز)' : 'Sana (Clear, starts in English)' },
  ];
  const usagePercent = Math.min(
    100,
    Math.round((settings.monthlyMinutesUsed / settings.monthlyMinutesLimit) * 100)
  );

  return (
    <AppShell showNav={false} showMobileHeader={false}>
      <div className="px-page-margin md:px-0 py-gutter-xl md:py-0 flex flex-col gap-gutter-xl">
        {/* Header */}
        <header className="flex items-center gap-gutter-md">
          <button
            type="button"
            onClick={goBack}
            aria-label={t.backLabel}
            className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container transition-colors"
          >
            <span className="material-symbols-outlined text-[22px] rtl:rotate-180" aria-hidden="true">
              arrow_back
            </span>
          </button>
          <h1 className="font-headline text-headline-lg-mobile text-light-on-surface dark:text-dark-on-surface">
            {t.settingsTitle}
          </h1>
        </header>

        <main className="flex flex-col gap-gutter-lg md:grid md:grid-cols-12 md:gap-8">
          <div className="md:col-span-6 flex flex-col gap-gutter-lg">
            {/* Appearance (Dark / Light) */}
            <section className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
              <h2 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                {t.settingsAppearance}
              </h2>
              <div className="grid grid-cols-2 gap-gutter-sm">
                <button
                  type="button"
                  onClick={() => setTheme('dark')}
                  aria-pressed={theme === 'dark'}
                  className={`min-h-[48px] rounded-full font-label text-label-md inline-flex items-center justify-center gap-1.5 transition-colors ${
                    theme === 'dark'
                      ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                      : 'bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container'
                  }`}
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    dark_mode
                  </span>
                  <span>{t.settingsDarkMode}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTheme('light')}
                  aria-pressed={theme === 'light'}
                  className={`min-h-[48px] rounded-full font-label text-label-md inline-flex items-center justify-center gap-1.5 transition-colors ${
                    theme === 'light'
                      ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                      : 'bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container'
                  }`}
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    light_mode
                  </span>
                  <span>{t.settingsLightMode}</span>
                </button>
              </div>
            </section>

            {/* Language & RTL Layout */}
            <section className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
              <h2 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                {t.settingsLanguageDir}
              </h2>
              <div className="grid grid-cols-2 gap-gutter-sm">
                <button
                  type="button"
                  onClick={() => setLang('en')}
                  className={`min-h-[48px] rounded-full font-label text-label-md transition-colors ${
                    lang === 'en'
                      ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                      : 'bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container'
                  }`}
                >
                  English (LTR)
                </button>
                <button
                  type="button"
                  onClick={() => setLang('ur')}
                  className={`min-h-[48px] rounded-full font-label text-label-md font-urdu transition-colors ${
                    lang === 'ur'
                      ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                      : 'bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container'
                  }`}
                >
                  اردو (RTL)
                </button>
              </div>
            </section>

            {/* Voice Preferences */}
            <section className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
              <h2 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                {t.settingsVoiceHeading}
              </h2>
              <label className="flex justify-between items-center gap-3 min-h-[44px]">
                <span className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">
                  {t.settingsVoicePersona}
                </span>
                <select
                  value={settings.voicePersona}
                  onChange={(e) => updateSettings({ voicePersona: e.target.value })}
                  className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-3 py-1.5 font-label text-label-md text-light-primary dark:text-dark-primary focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
                >
                  {personas.map((p) => (
                    <option key={p.value} value={p.value}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex justify-between items-center gap-3 min-h-[44px] border-t border-light-outline-variant dark:border-dark-outline-variant pt-gutter-sm">
                <span className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">
                  {lang === 'ur' ? 'کیپشن کی تحریر' : 'Caption script'}
                </span>
                <select
                  value={settings.captionScript ?? 'roman'}
                  onChange={(e) => updateSettings({ captionScript: e.target.value as 'roman' | 'both' })}
                  className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-3 py-1.5 font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
                >
                  <option value="roman">{lang === 'ur' ? 'رومن اردو' : 'Roman Urdu'}</option>
                  <option value="both">{lang === 'ur' ? 'اردو اور انگریزی' : 'Urdu + English'}</option>
                </select>
              </label>
              <label className="flex items-center justify-between gap-gutter-md min-h-[48px] border-t border-light-outline-variant dark:border-dark-outline-variant pt-gutter-sm cursor-pointer">
                <span className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">
                  {t.settingsSpeakTypedReplies}
                </span>
                <input
                  type="checkbox"
                  checked={settings.speakAloudWithBrowserTts}
                  onChange={(e) => updateSettings({ speakAloudWithBrowserTts: e.target.checked })}
                  className="w-5 h-5 rounded text-light-primary dark:text-dark-primary focus:ring-light-primary dark:focus:ring-dark-primary"
                />
              </label>
            </section>
          </div>

          <div className="md:col-span-6 flex flex-col gap-gutter-lg">
            {/* Accessibility & Visual Notifications */}
            <section className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
              <h2 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                {t.settingsVisualAlertsHeading}
              </h2>
              <label className="flex items-center justify-between gap-gutter-md min-h-[48px] cursor-pointer">
                <span className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">
                  {t.settingsCameraFlash}
                </span>
                <input
                  type="checkbox"
                  checked={settings.cameraFlashAlert}
                  onChange={(e) => {
                    updateSettings({ cameraFlashAlert: e.target.checked });
                    if (e.target.checked) enableAlerts({ flash: true });
                  }}
                  className="w-5 h-5 rounded text-light-primary dark:text-dark-primary focus:ring-light-primary dark:focus:ring-dark-primary"
                />
              </label>
              <label className="flex items-center justify-between gap-gutter-md min-h-[48px] border-t border-light-outline-variant dark:border-dark-outline-variant pt-gutter-sm cursor-pointer">
                <span className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">
                  {t.settingsStrongVibration}
                </span>
                <input
                  type="checkbox"
                  checked={settings.strongVibrationPause}
                  onChange={(e) => {
                    updateSettings({ strongVibrationPause: e.target.checked });
                    if (e.target.checked) enableAlerts({});
                  }}
                  className="w-5 h-5 rounded text-light-primary dark:text-dark-primary focus:ring-light-primary dark:focus:ring-dark-primary"
                />
              </label>
              <div className="flex items-center justify-between gap-gutter-md min-h-[48px] border-t border-light-outline-variant dark:border-dark-outline-variant pt-gutter-sm">
                <span className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface" aria-live="polite">
                  {testResult === 'sent'
                    ? lang === 'ur'
                      ? 'آزمائشی اطلاع بھیج دی گئی'
                      : 'Sent: a test notification is on its way'
                    : testResult === 'no-push'
                    ? lang === 'ur'
                      ? 'اس فون پر اطلاعات بند ہیں'
                      : 'Notifications are off on this device'
                    : lang === 'ur'
                    ? 'فلیش، وائبریشن اور اطلاع آزمائیں'
                    : 'Try the flash, vibration and a notification'}
                </span>
                <button
                  type="button"
                  disabled={testResult === 'testing'}
                  onClick={() => {
                    setTestResult('testing');
                    void testAlerts().then(setTestResult);
                  }}
                  className="min-h-[40px] px-4 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-label text-label-md shrink-0"
                >
                  {lang === 'ur' ? 'آزمائیں' : 'Test alerts'}
                </button>
              </div>
            </section>

            {/* Privacy & Usage Limits */}
            <section className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
              <h2 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                {t.settingsPrivacyHeading}
              </h2>
              <div className="flex justify-between items-center">
                <span className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">
                  {t.settingsMonthlyMinutes}
                </span>
                <span className="font-mono text-mono-md text-light-on-surface dark:text-dark-on-surface tabular-nums">
                  {settings.monthlyMinutesUsed} / {settings.monthlyMinutesLimit} {t.settingsMinutesUnit}
                </span>
              </div>
              <div className="w-full h-2.5 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high overflow-hidden">
                <div
                  className="h-full bg-light-primary dark:bg-dark-primary rounded-full transition-all"
                  style={{ width: `${usagePercent}%` }}
                />
              </div>
              <label className="flex items-center justify-between gap-gutter-md min-h-[48px] border-t border-light-outline-variant dark:border-dark-outline-variant pt-gutter-sm cursor-pointer">
                <span className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">
                  {t.settingsSaveTranscripts}
                </span>
                <input
                  type="checkbox"
                  checked={settings.saveTranscripts30Days}
                  onChange={(e) => updateSettings({ saveTranscripts30Days: e.target.checked })}
                  className="w-5 h-5 rounded text-light-primary dark:text-dark-primary focus:ring-light-primary dark:focus:ring-dark-primary"
                />
              </label>
            </section>

            {/* Install App (not shown inside the installed app) */}
            {!pwa.isInstalled && (
              <button
                type="button"
                onClick={() => navigate('install')}
                className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg flex items-center justify-between gap-gutter-md hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low text-start transition-colors"
              >
                <div className="flex items-center gap-gutter-md min-w-0">
                  <span className="material-symbols-outlined text-[22px] text-light-primary dark:text-dark-primary shrink-0" aria-hidden="true">
                    install_mobile
                  </span>
                  <div className="flex flex-col min-w-0">
                    <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface truncate">
                      {t.settingsInstallTitle}
                    </span>
                    <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                      {t.settingsInstallSub}
                    </span>
                  </div>
                </div>
                <span className="material-symbols-outlined text-[20px] text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0 rtl:rotate-180" aria-hidden="true">
                  chevron_right
                </span>
              </button>
            )}

            {/* Destructive Data Deletion (isolated at bottom) */}
            <section className="rounded-lg bg-light-error-container/40 dark:bg-dark-error-container/40 border border-light-error/30 dark:border-dark-error/30 p-gutter-lg flex flex-col gap-gutter-sm">
              <h2 className="font-title text-title-md text-light-on-error-container dark:text-dark-on-error-container">
                {t.settingsDeleteHeading}
              </h2>
              <p className="font-body text-body-md text-light-on-error-container dark:text-dark-on-error-container">
                {t.settingsDeleteDesc}
              </p>
              {!confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="min-h-[48px] px-5 rounded-full bg-light-error dark:bg-dark-error text-light-on-error dark:text-dark-on-error font-label text-label-lg w-fit mt-1"
                >
                  {t.settingsDeleteBtn}
                </button>
              ) : (
                <div className="flex flex-wrap items-center gap-2 mt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmDelete(false);
                      resetAllData();
                    }}
                    className="min-h-[44px] px-5 rounded-full bg-light-error dark:bg-dark-error text-light-on-error dark:text-dark-on-error font-label text-label-md"
                  >
                    {t.settingsConfirmDeleteBtn}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="min-h-[44px] px-4 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-label text-label-md"
                  >
                    {t.settingsCancelBtn}
                  </button>
                </div>
              )}
            </section>
          </div>
        </main>
      </div>
    </AppShell>
  );
}
