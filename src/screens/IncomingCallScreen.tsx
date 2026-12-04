import React from 'react';
import { useSuno } from '../context/SunoContext';

export function IncomingCallScreen() {
  const { incomingCall, dismissIncomingCall, declineIncomingCall, startLiveCall, navigate } = useSuno();

  const handleAnswerWithSuno = () => {
    dismissIncomingCall();
    startLiveCall({
      contactName: incomingCall.contactName,
      contactNumber: incomingCall.contactNumber,
      mode: 'assisted',
      taskPrompt: `Live assisted call with ${incomingCall.contactName}.`,
    });
  };

  const handleLetAiHandle = () => {
    dismissIncomingCall();
    startLiveCall({
      contactName: incomingCall.contactName,
      contactNumber: incomingCall.contactNumber,
      mode: 'ai',
      taskPrompt: `Screen incoming call from ${incomingCall.contactName}, ask what they need, and pause for Bilal's reply if action is needed.`,
    });
  };

  const handleDecline = () => {
    declineIncomingCall();
    navigate('home');
  };

  return (
    <div className="min-h-screen bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface flex flex-col justify-between px-page-margin py-gutter-xl">
      <div className="max-w-[390px] md:max-w-lg mx-auto w-full flex-1 flex flex-col justify-between gap-gutter-xl">
        {/* Prominent Visual Ringing Indicator (never sound or color alone) */}
        <header
          className="rounded-lg bg-warning-container dark:bg-dark-tertiary-container border-2 border-warning dark:border-dark-tertiary px-gutter-lg py-gutter-md flex items-center justify-between gap-gutter-sm"
          role="status"
          aria-live="polite"
        >
          <div className="flex items-center gap-gutter-sm">
            <span className="material-symbols-outlined text-[22px] text-on-warning-container dark:text-dark-on-tertiary-container" aria-hidden="true">
              ring_volume
            </span>
            <span className="font-label text-label-lg text-on-warning-container dark:text-dark-on-tertiary-container">
              Incoming call · Ringing
            </span>
          </div>
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest text-on-warning-container dark:text-dark-on-tertiary-container font-label text-label-sm border border-warning/30 dark:border-dark-tertiary/40">
            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
              vibration
            </span>
            Haptic + Flash
          </span>
        </header>

        {/* Caller Identity with Concentric Visual Ring Frame */}
        <main className="flex flex-col items-center text-center gap-gutter-lg my-auto">
          <div className="p-4 rounded-full border-2 border-light-primary/30 dark:border-dark-primary/30 bg-light-surface-container-low dark:bg-dark-surface-container-low ring-pulse-frame">
            <div className="p-3 rounded-full border-2 border-light-primary dark:border-dark-primary bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest">
              <div className="w-24 h-24 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary flex items-center justify-center font-display text-display-lg-mobile">
                {incomingCall.initials}
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-light-secondary dark:text-dark-secondary">
              {incomingCall.role} · Speaks {incomingCall.languages}
            </span>
            <h1 className="font-display text-display-lg-mobile text-light-on-surface dark:text-dark-on-surface text-balance">
              {incomingCall.contactName}
            </h1>
            <p dir="ltr" className="font-mono text-mono-md text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
              {incomingCall.contactNumber} · {incomingCall.city}
            </p>
          </div>

          <div className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-gutter-lg py-gutter-md max-w-[320px]">
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant text-pretty">
              Caller hears a regular ring. Suno starts live captions the moment you answer, or speaks for you if you let AI handle it.
            </p>
          </div>
        </main>

        {/* Clear Call Actions */}
        <footer className="flex flex-col gap-gutter-md">
          <button
            type="button"
            onClick={handleAnswerWithSuno}
            className="w-full inline-flex items-center justify-center gap-gutter-sm min-h-14 px-6 py-3 rounded-full bg-light-secondary dark:bg-dark-secondary text-light-on-secondary dark:text-dark-on-secondary font-label text-label-lg hover:opacity-95"
          >
            <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
              closed_caption
            </span>
            <span>Answer with Suno</span>
          </button>

          <button
            type="button"
            onClick={handleLetAiHandle}
            className="w-full inline-flex items-center justify-center gap-gutter-sm min-h-14 px-6 py-3 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg hover:bg-light-primary-container dark:hover:bg-dark-primary-container dark:hover:text-dark-on-primary-container"
          >
            <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
              smart_toy
            </span>
            <span>Let AI handle it</span>
          </button>

          <button
            type="button"
            onClick={handleDecline}
            className="w-full inline-flex items-center justify-center gap-gutter-sm min-h-[52px] px-6 py-3 rounded-full bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container border border-light-error/30 dark:border-dark-error/30 font-label text-label-lg hover:bg-light-error dark:hover:bg-dark-error hover:text-light-on-error dark:hover:text-dark-on-error"
          >
            <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
              call_end
            </span>
            <span>Decline call</span>
          </button>
        </footer>
      </div>
    </div>
  );
}
