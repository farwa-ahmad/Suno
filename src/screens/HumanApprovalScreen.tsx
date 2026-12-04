import React, { useState } from 'react';
import { formatSeconds, useSuno } from '../context/SunoContext';

export function HumanApprovalScreen() {
  const { activeCall, aiLoading, navigate, resolveInteractionCard } = useSuno();
  const [alternativeText, setAlternativeText] = useState('');

  const details = activeCall?.activeCard?.approvalDetails ?? {
    subject: 'Dr. Tariq Mahmood',
    dateTime: 'Thu, 14 Dec · 3:30 PM',
    location: 'Clinic 2, Main Campus',
    amountLabel: 'Consultation fee',
    amountValue: 'PKR 2,500',
    lastHeard:
      "\"Dr. Tariq's fee is PKR 2,500 at reception. Thursday 3:30 PM is available if you'd like me to lock it in.\"",
  };

  const contactName = activeCall?.contactName ?? 'Aga Khan Hospital';
  const elapsed = formatSeconds(activeCall?.elapsedSeconds ?? 134);

  const handleApprove = async () => {
    await resolveInteractionCard(
      `Approved ${details.dateTime} · ${details.amountValue}`,
      `Confirmed, please lock in ${details.dateTime} with ${details.amountValue}.`,
      { answer: activeCall?.activeCard?.primaryAnswer ?? 'Yes' }
    );
    navigate('active-call');
  };

  const handleSendAlternative = async () => {
    const alt = alternativeText.trim() || 'Ask for 4:45 PM or Friday morning';
    await resolveInteractionCard(`Suggested alternative: ${alt}`, alt, { answer: alt });
    navigate('active-call');
  };

  const handleReject = async () => {
    await resolveInteractionCard('Rejected offer', 'Thank you, we will not confirm this option right now.', {
      answer: activeCall?.activeCard?.tertiaryAnswer ?? 'No',
    });
    navigate('active-call');
  };

  return (
    <div className="min-h-screen bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface flex flex-col justify-between px-page-margin py-gutter-xl">
      <div className="max-w-[390px] md:max-w-xl mx-auto w-full flex-1 flex flex-col justify-between gap-gutter-lg">
        <div className="flex flex-col gap-gutter-lg">
          {/* Live Call Context Preserved at Top */}
          <header className="flex items-center justify-between gap-gutter-sm">
            <button
              type="button"
              onClick={() => navigate('active-call')}
              aria-label="Back to active call"
              className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container"
            >
              <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                arrow_back
              </span>
            </button>
            <div className="flex flex-col items-center">
              <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                {contactName}
              </span>
              <span className="font-mono text-mono-sm text-on-warning-container dark:text-dark-on-tertiary-container tabular-nums">
                Call paused · {elapsed}
              </span>
            </div>
            <span className="w-12" aria-hidden="true" />
          </header>

          {/* Live Conversation Context Strip */}
          <section
            aria-label="Recent conversation context"
            className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-gutter-xs"
          >
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant flex items-center gap-1">
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                subtitles
              </span>
              Last heard from caller
            </span>
            <p className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface text-pretty">
              {details.lastHeard || activeCall?.lastHeardQuote}
            </p>
          </section>

          {/* Proposed Commitment Card */}
          <main className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border-2 border-warning dark:border-dark-tertiary p-gutter-lg flex flex-col gap-gutter-lg">
            <div className="flex flex-col gap-gutter-xs">
              <span className="inline-flex items-center gap-1 font-label text-label-sm text-on-warning-container dark:text-dark-on-tertiary-container bg-warning-container dark:bg-dark-tertiary-container px-2.5 py-1 rounded-full w-fit">
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  verified_user
                </span>
                Approval required before Suno commits
              </span>
              <h1 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
                Confirm commitment &amp; fee
              </h1>
            </div>

            <dl className="flex flex-col gap-gutter-md border-t border-b border-light-outline-variant dark:border-dark-outline-variant py-gutter-md">
              <div className="flex items-center justify-between gap-gutter-sm">
                <dt className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Subject
                </dt>
                <dd className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface text-end">
                  {details.subject}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-gutter-sm">
                <dt className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Date &amp; time
                </dt>
                <dd className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface text-end">
                  {details.dateTime}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-gutter-sm">
                <dt className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Location
                </dt>
                <dd className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface text-end">
                  {details.location}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-gutter-sm">
                <dt className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {details.amountLabel}
                </dt>
                <dd className="font-mono text-title-lg text-light-primary dark:text-dark-primary tabular-nums">
                  {details.amountValue}
                </dd>
              </div>
            </dl>

            {/* Suggest Alternative Input */}
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                Or suggest an alternative to Suno
              </span>
              <input
                type="text"
                value={alternativeText}
                onChange={(e) => setAlternativeText(e.target.value)}
                placeholder="e.g. Ask for 4:45 PM or Friday morning"
                className="min-h-[48px] w-full rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline dark:border-dark-outline px-4 py-3 font-body text-body-md text-light-on-surface dark:text-dark-on-surface placeholder:text-light-outline dark:placeholder:text-dark-outline focus:border-light-primary dark:focus:border-dark-primary focus:ring-2 focus:ring-light-primary/20 dark:focus:ring-dark-primary/20 focus:outline-none"
              />
            </label>
          </main>
        </div>

        {/* Approval Actions */}
        <footer className="flex flex-col gap-gutter-sm">
          <button
            type="button"
            disabled={aiLoading}
            onClick={() => void handleApprove()}
            className="w-full inline-flex items-center justify-center gap-gutter-sm min-h-14 px-6 py-3 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg hover:bg-light-primary-container dark:hover:bg-dark-primary-container dark:hover:text-dark-on-primary-container disabled:opacity-50"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              check_circle
            </span>
            <span>Approve &amp; confirm {details.amountValue}</span>
          </button>
          <div className="grid grid-cols-2 gap-gutter-sm">
            <button
              type="button"
              disabled={aiLoading}
              onClick={() => void handleSendAlternative()}
              className="min-h-[48px] px-4 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-label text-label-md inline-flex items-center justify-center hover:bg-light-surface-container dark:hover:bg-dark-surface-container disabled:opacity-50"
            >
              Send alternative
            </button>
            <button
              type="button"
              disabled={aiLoading}
              onClick={() => void handleReject()}
              className="min-h-[48px] px-4 rounded-full bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container font-label text-label-md inline-flex items-center justify-center disabled:opacity-50"
            >
              Reject offer
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}
