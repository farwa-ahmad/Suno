import React, { useEffect, useState } from 'react';
import { useSuno } from '../context/SunoContext';
import { InstallMode, installMode, onInstallChange, promptInstall } from '../lib/install';

const DISMISS_KEY = 'suno-install-dismissed-at';
const DISMISS_DAYS = 7;

function dismissedRecently(): boolean {
  try {
    return Date.now() - Number(localStorage.getItem(DISMISS_KEY) || 0) < DISMISS_DAYS * 86_400_000;
  } catch {
    return false;
  }
}

/** "Install Suno": shown in the browser only, until the app is installed or the user taps "Not now" (for a week). */
export function InstallBanner() {
  const { lang } = useSuno();
  const [mode, setMode] = useState<InstallMode>(() => installMode());
  const [hidden, setHidden] = useState(dismissedRecently);

  useEffect(() => onInstallChange(() => setMode(installMode())), []);

  if (!mode || hidden) return null;
  const ur = lang === 'ur';

  const dismiss = () => {
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      // private browsing: hide it for this visit only
    }
    setHidden(true);
  };

  return (
    <section
      aria-labelledby="install-suno-title"
      className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg flex flex-col gap-gutter-md"
    >
      <div className="flex items-start gap-gutter-sm">
        <span className="material-symbols-outlined text-[24px] text-light-primary dark:text-dark-primary shrink-0" aria-hidden="true">
          install_mobile
        </span>
        <div className="flex flex-col gap-gutter-xs" dir={ur ? 'rtl' : undefined} lang={ur ? 'ur' : undefined}>
          <h2 id="install-suno-title" className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
            {ur ? 'سُنو انسٹال کریں' : 'Install Suno'}
          </h2>
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {mode === 'ios'
              ? ur
                ? 'شیئر کا بٹن دبائیں، پھر "Add to Home Screen"۔ اس کے بعد کال کی اطلاعات بھی ملیں گی۔'
                : 'Tap Share, then "Add to Home Screen". Suno can then notify you of calls.'
              : ur
              ? 'ہوم اسکرین سے ایپ کی طرح کھولیں اور کال کی اطلاعات پائیں۔'
              : 'Open it from your home screen like an app, with call alerts.'}
          </p>
        </div>
      </div>
      <div className="flex justify-end gap-gutter-sm">
        <button
          type="button"
          onClick={dismiss}
          className="min-h-[40px] px-4 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-label text-label-md"
        >
          {ur ? 'ابھی نہیں' : 'Not now'}
        </button>
        {mode === 'prompt' && (
          <button
            type="button"
            onClick={() => void promptInstall().then(() => setMode(installMode()))}
            className="inline-flex items-center justify-center min-h-[48px] px-5 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg shrink-0 hover:bg-light-primary-container dark:hover:bg-dark-primary-container dark:hover:text-dark-on-primary-container"
          >
            {ur ? 'انسٹال کریں' : 'Install'}
          </button>
        )}
      </div>
    </section>
  );
}
