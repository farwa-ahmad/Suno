import React, { useState } from 'react';
import { useSuno } from '../context/SunoContext';

export function OnboardingScreen() {
  const { lang, setLang, theme, setTheme, t, signIn, userName, userPhone } = useSuno();
  const [nameInput, setNameInput] = useState(userName);
  const [phoneInput, setPhoneInput] = useState(userPhone);
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('482910');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSendOtp = () => {
    if (!nameInput.trim() || !phoneInput.trim()) {
      setErrorMsg(lang === 'ur' ? 'براہ کرم اپنا نام اور موبائل نمبر درج کریں۔' : 'Please enter your name and mobile number.');
      return;
    }
    setErrorMsg(null);
    setOtpSent(true);
  };

  const handleVerifyOtp = () => {
    if (otpCode.trim().length < 4) {
      setErrorMsg(lang === 'ur' ? 'براہ کرم 6 ہندسوں کا ایس ایم ایس کوڈ درج کریں۔' : 'Please enter the SMS verification code.');
      return;
    }
    setErrorMsg(null);
    signIn(nameInput, phoneInput);
  };

  return (
    <div className="min-h-screen bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface flex flex-col justify-between px-page-margin md:px-10 py-gutter-xl md:py-10">
      <div className="w-full max-w-[390px] md:max-w-5xl mx-auto flex-1 flex flex-col justify-between gap-gutter-xl">
        {/* Top bar: Brand + Theme & Language switch */}
        <header className="flex items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm">
            <div className="w-10 h-10 rounded-md bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary flex items-center justify-center">
              <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                hearing
              </span>
            </div>
            <span className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
              {t.appName}
            </span>
          </div>

          <div className="flex items-center gap-gutter-sm">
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
          </div>
        </header>

        {/* Main 2-column responsive layout */}
        <main className="flex flex-col md:grid md:grid-cols-12 md:items-center gap-gutter-xl md:gap-12 my-auto">
          <div className="md:col-span-7 flex flex-col gap-gutter-xl">
            {/* Value proposition */}
            <section className="flex flex-col gap-gutter-md">
              <span
                role="status"
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-success-container dark:bg-dark-secondary-container text-on-success-container dark:text-dark-on-secondary-container border border-success/20 dark:border-dark-secondary/30 font-label text-label-sm w-fit"
              >
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  verified_user
                </span>
                <span>{t.onboardingBadge}</span>
              </span>
              <h1 className="font-display text-display-lg-mobile md:text-display-lg text-light-on-surface dark:text-dark-on-surface text-balance">
                {t.onboardingTitle}
              </h1>
              <p className="font-body text-body-lg text-light-on-surface-variant dark:text-dark-on-surface-variant text-pretty max-w-xl">
                {t.onboardingSubtitle}
              </p>
            </section>

            {/* Concise capabilities */}
            <section className="flex flex-col sm:grid sm:grid-cols-2 gap-gutter-sm" aria-label="How Suno helps">
              <div className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex items-center gap-gutter-md">
                <div className="w-10 h-10 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    closed_caption
                  </span>
                </div>
                <div className="flex flex-col">
                  <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                    {t.capCaptionsTitle}
                  </span>
                  <span className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {t.capCaptionsDesc}
                  </span>
                </div>
              </div>

              <div className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex items-center gap-gutter-md">
                <div className="w-10 h-10 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    smart_toy
                  </span>
                </div>
                <div className="flex flex-col">
                  <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                    {t.capDelegationTitle}
                  </span>
                  <span className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {t.capDelegationDesc}
                  </span>
                </div>
              </div>
            </section>
          </div>

          {/* Account creation / sign-in */}
          <section className="md:col-span-5 rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
            <h2 className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
              {t.createAccountTitle}
            </h2>

            {errorMsg && (
              <div
                role="alert"
                className="rounded-md bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container px-3 py-2 font-label text-label-md"
              >
                {errorMsg}
              </div>
            )}

            {!otpSent ? (
              <>
                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                    {t.fullNameLabel}
                  </span>
                  <input
                    type="text"
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    className="min-h-[48px] w-full rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline dark:border-dark-outline px-4 py-3 font-body text-body-md text-light-on-surface dark:text-dark-on-surface focus:border-light-primary dark:focus:border-dark-primary focus:ring-2 focus:ring-light-primary/20 dark:focus:ring-dark-primary/20 focus:outline-none"
                  />
                </label>

                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                    {t.mobileNumberLabel}
                  </span>
                  <input
                    type="tel"
                    inputMode="tel"
                    dir="ltr"
                    value={phoneInput}
                    onChange={(e) => setPhoneInput(e.target.value)}
                    className="min-h-[48px] w-full rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline dark:border-dark-outline px-4 py-3 font-mono text-mono-md text-light-on-surface dark:text-dark-on-surface tabular-nums focus:border-light-primary dark:focus:border-dark-primary focus:ring-2 focus:ring-light-primary/20 dark:focus:ring-dark-primary/20 focus:outline-none"
                  />
                  <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {t.mobileNumberHint}
                  </span>
                </label>

                <button
                  type="button"
                  onClick={handleSendOtp}
                  className="w-full inline-flex items-center justify-center gap-gutter-sm min-h-[48px] px-6 py-3 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg hover:bg-light-primary-container dark:hover:bg-dark-primary-container dark:hover:text-dark-on-primary-container focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary dark:focus-visible:outline-dark-primary"
                >
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    sms
                  </span>
                  <span>{t.sendSmsBtn}</span>
                </button>

                <button
                  type="button"
                  onClick={() => signIn(nameInput, phoneInput)}
                  className="w-full inline-flex items-center justify-center min-h-[48px] px-5 py-3 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface font-label text-label-lg border border-light-outline-variant dark:border-dark-outline-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container"
                >
                  <span>{t.alreadyHaveAccountBtn}</span>
                </button>
              </>
            ) : (
              <>
                <div className="rounded-md bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container px-3.5 py-2.5 font-body text-body-md">
                  {lang === 'ur'
                    ? `${phoneInput} پر 6 ہندسوں کا ایس ایم ایس کوڈ بھیجا گیا ہے۔`
                    : `6-digit SMS verification code sent to ${phoneInput}.`}
                </div>

                <label className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                    {lang === 'ur' ? 'تصدیقی کوڈ' : 'Verification code'}
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    dir="ltr"
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value)}
                    className="min-h-[48px] w-full rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline dark:border-dark-outline px-4 py-3 font-mono text-headline-md text-center tracking-widest text-light-on-surface dark:text-dark-on-surface tabular-nums focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
                  />
                </label>

                <button
                  type="button"
                  onClick={handleVerifyOtp}
                  className="w-full inline-flex items-center justify-center gap-gutter-sm min-h-[48px] px-6 py-3 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg hover:bg-light-primary-container dark:hover:bg-dark-primary-container dark:hover:text-dark-on-primary-container"
                >
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    check_circle
                  </span>
                  <span>{lang === 'ur' ? 'تصدیق کریں اور شروع کریں' : 'Verify & continue'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setOtpSent(false)}
                  className="w-full inline-flex items-center justify-center min-h-[44px] px-5 py-2.5 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface font-label text-label-md border border-light-outline-variant dark:border-dark-outline-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container"
                >
                  {lang === 'ur' ? 'نمبر تبدیل کریں' : 'Change mobile number'}
                </button>
              </>
            )}
          </section>
        </main>

        <footer className="text-center">
          <p className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {t.onboardingFooter}
          </p>
        </footer>
      </div>
    </div>
  );
}
