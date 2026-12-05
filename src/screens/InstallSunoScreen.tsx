import React, { useState } from 'react';
import { useSuno } from '../context/SunoContext';

export function InstallSunoScreen() {
  const { goBack, navigate, lang, setLang, t, pwa, enableAlerts } = useSuno();
  const [platform, setPlatform] = useState<'android' | 'ios'>(() => (pwa.isIOS ? 'ios' : 'android'));
  const [installFeedback, setInstallFeedback] = useState<'none' | 'installed' | 'manual'>('none');

  const handleInstallClick = async () => {
    if (pwa.isInstalled) {
      navigate('home');
      return;
    }

    if (pwa.isInstallable) {
      const accepted = await pwa.install();
      if (accepted) {
        setInstallFeedback('installed');
      }
      return;
    }

    if (pwa.isIOS) {
      setPlatform('ios');
    }
    setInstallFeedback('manual');
  };

  return (
    <div className="min-h-screen bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface flex flex-col justify-between px-page-margin md:px-10 py-gutter-xl md:py-10">
      <div className="w-full max-w-[390px] md:max-w-xl mx-auto flex-1 flex flex-col justify-between gap-gutter-xl">
        <div className="flex flex-col gap-gutter-lg">
          {/* Header */}
          <header className="flex items-center justify-between gap-gutter-sm">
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

            <div
              className="inline-flex rounded-full bg-light-surface-container dark:bg-dark-surface-container p-1 border border-light-outline-variant dark:border-dark-outline-variant"
              role="group"
              aria-label="Language selector"
            >
              <button
                type="button"
                onClick={() => setLang('en')}
                className={`min-h-[36px] px-3.5 rounded-full font-label text-label-sm transition-colors ${
                  lang === 'en'
                    ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                }`}
              >
                English
              </button>
              <button
                type="button"
                onClick={() => setLang('ur')}
                className={`min-h-[36px] px-3.5 rounded-full font-label text-label-sm font-urdu transition-colors ${
                  lang === 'ur'
                    ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                }`}
              >
                اردو
              </button>
            </div>
          </header>

          <main className="flex flex-col gap-gutter-lg">
            {/* App Identity & Headline */}
            <section className="flex flex-col gap-gutter-md">
              <div className="flex items-center gap-gutter-md">
                <div className="w-14 h-14 rounded-lg bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[28px]" aria-hidden="true">
                    hearing
                  </span>
                </div>
                <div className="flex flex-col gap-gutter-xs">
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-success-container dark:bg-dark-secondary-container text-on-success-container dark:text-dark-on-secondary-container font-label text-label-sm w-fit">
                    <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                      verified
                    </span>
                    <span>
                      {pwa.isInstalled || installFeedback === 'installed'
                        ? t.installAlreadyInstalledBadge
                        : t.installReadyBadge}
                    </span>
                  </span>
                  <h1 className="font-headline text-headline-lg-mobile text-light-on-surface dark:text-dark-on-surface">
                    {t.installTitle}
                  </h1>
                </div>
              </div>
              <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant text-pretty">
                {t.installSubtitle}
              </p>
            </section>

            {/* Device Tabs */}
            <section
              aria-label="Device type"
              className="grid grid-cols-2 gap-gutter-sm bg-light-surface-container-low dark:bg-dark-surface-container-low p-1 rounded-full border border-light-outline-variant dark:border-dark-outline-variant"
            >
              <button
                type="button"
                onClick={() => setPlatform('android')}
                aria-pressed={platform === 'android'}
                className={`min-h-[44px] px-3 rounded-full font-label text-label-md inline-flex items-center justify-center gap-1.5 transition-colors ${
                  platform === 'android'
                    ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container'
                }`}
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  android
                </span>
                <span>{t.installAndroidTab}</span>
              </button>
              <button
                type="button"
                onClick={() => setPlatform('ios')}
                aria-pressed={platform === 'ios'}
                className={`min-h-[44px] px-3 rounded-full font-label text-label-md inline-flex items-center justify-center gap-1.5 transition-colors ${
                  platform === 'ios'
                    ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container'
                }`}
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  phone_iphone
                </span>
                <span>{t.installIosTab}</span>
              </button>
            </section>

            {/* Android Install Steps */}
            {platform === 'android' ? (
              <section className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
                <h2 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                  {t.installAndroidHeading}
                </h2>
                <ol className="flex flex-col gap-gutter-md">
                  <li className="flex items-start gap-gutter-md">
                    <span className="w-8 h-8 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container font-mono text-mono-sm flex items-center justify-center shrink-0">
                      1
                    </span>
                    <div className="flex flex-col">
                      <span className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
                        {t.installAndroidStep1Title}
                      </span>
                      <span className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        {t.installAndroidStep1Desc}
                      </span>
                    </div>
                  </li>
                  <li className="flex items-start gap-gutter-md border-t border-light-outline-variant dark:border-dark-outline-variant pt-gutter-md">
                    <span className="w-8 h-8 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container font-mono text-mono-sm flex items-center justify-center shrink-0">
                      2
                    </span>
                    <button type="button" onClick={() => enableAlerts({})} className="flex flex-col text-start">
                      <span className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
                        {t.installAndroidStep2Title}
                      </span>
                      <span className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        {t.installAndroidStep2Desc}
                      </span>
                    </button>
                  </li>
                </ol>
              </section>
            ) : (
              /* iOS Install Steps */
              <section className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
                <h2 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                  {t.installIosHeading}
                </h2>
                <ol className="flex flex-col gap-gutter-md">
                  <li className="flex items-start gap-gutter-md">
                    <span className="w-8 h-8 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container font-mono text-mono-sm flex items-center justify-center shrink-0">
                      1
                    </span>
                    <div className="flex flex-col">
                      <span className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
                        {t.installIosStep1Title}
                      </span>
                      <span className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        {t.installIosStep1Desc}
                      </span>
                    </div>
                  </li>
                  <li className="flex items-start gap-gutter-md border-t border-light-outline-variant dark:border-dark-outline-variant pt-gutter-md">
                    <span className="w-8 h-8 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container font-mono text-mono-sm flex items-center justify-center shrink-0">
                      2
                    </span>
                    <div className="flex flex-col">
                      <span className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
                        {t.installIosStep2Title}
                      </span>
                      <span className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        {t.installIosStep2Desc}
                      </span>
                    </div>
                  </li>
                </ol>
              </section>
            )}

            {/* Accessibility & Privacy Guarantee */}
            <section className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex items-center gap-gutter-md">
              <span className="material-symbols-outlined text-[22px] text-light-secondary dark:text-dark-secondary shrink-0" aria-hidden="true">
                lock
              </span>
              <span className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {t.installCarrierNote}
              </span>
            </section>

            {/* Install Guidance / Confirmation Feedback */}
            {installFeedback === 'installed' && (
              <div
                role="status"
                className="rounded-lg bg-success-container dark:bg-dark-secondary-container border border-success/30 dark:border-dark-secondary/40 p-gutter-md flex items-center gap-gutter-sm text-on-success-container dark:text-dark-on-secondary-container"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  check_circle
                </span>
                <span className="font-body text-body-md">{t.installSuccessMsg}</span>
              </div>
            )}

            {installFeedback === 'manual' && (
              <div
                role="status"
                className="rounded-lg bg-warning-container dark:bg-dark-tertiary-container border border-warning/30 dark:border-dark-tertiary/40 p-gutter-md flex items-start gap-gutter-sm text-on-warning-container dark:text-dark-on-tertiary-container"
              >
                <span className="material-symbols-outlined text-[20px] shrink-0 mt-0.5" aria-hidden="true">
                  info
                </span>
                <span className="font-body text-body-md">
                  {platform === 'ios' ? t.installManualHintIos : t.installManualHintAndroid}
                </span>
              </div>
            )}
          </main>
        </div>

        {/* Primary Install Action */}
        <footer className="flex flex-col gap-gutter-sm">
          <button
            type="button"
            onClick={() => void handleInstallClick()}
            className="w-full inline-flex items-center justify-center gap-gutter-sm min-h-14 px-6 py-3 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg hover:bg-light-primary-container dark:hover:bg-dark-primary-container dark:hover:text-dark-on-primary-container transition-colors"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              {pwa.isInstalled || installFeedback === 'installed' ? 'check_circle' : 'install_mobile'}
            </span>
            <span>
              {pwa.isInstalled || installFeedback === 'installed' ? t.installOpenAppBtn : t.installCtaBtn}
            </span>
          </button>
          <button
            type="button"
            onClick={() => navigate('home')}
            className="w-full inline-flex items-center justify-center min-h-[48px] px-5 py-3 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface font-label text-label-lg border border-light-outline-variant dark:border-dark-outline-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container transition-colors"
          >
            <span>{t.installContinueBrowserBtn}</span>
          </button>
        </footer>
      </div>
    </div>
  );
}
