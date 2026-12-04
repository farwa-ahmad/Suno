import React from 'react';
import { AppShell } from '../components/AppShell';
import { useSuno } from '../context/SunoContext';
import { download } from '../lib/api';

export function CallOutcomeScreen() {
  const {
    t,
    callHistory,
    selectedOutcomeId,
    navigate,
    markCalendarAdded,
    setDialNumber,
    setDialMode,
    aiError,
    clearAiError,
    settings,
  } = useSuno();

  const record = callHistory.find((c) => c.id === selectedOutcomeId) ?? callHistory[0];

  if (!record) {
    return (
      <AppShell>
        <div className="px-page-margin py-gutter-xl text-center">
          <p className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">
            {t.noOutcomeSelected}
          </p>
          <button
            type="button"
            onClick={() => navigate('call-history')}
            className="mt-4 min-h-[48px] px-5 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md hover:bg-light-primary-container dark:hover:bg-dark-primary-container dark:hover:text-dark-on-primary-container transition-colors"
          >
            {t.goToCallHistoryBtn}
          </button>
        </div>
      </AppShell>
    );
  }

  const handleAddToCalendar = () => {
    if (record.real && record.hasBooking) {
      // Real booking: the server builds the invite from the verified date and time.
      download(`/api/calls/${record.id}/calendar.ics`, `suno-booking-${record.id}.ics`)
        .then(() => markCalendarAdded(record.id))
        .catch(() => undefined);
      return;
    }
    const title = encodeURIComponent(record.outcomeTitle);
    const details = encodeURIComponent(`${record.outcomeSummary}\n\n${record.followUpNote}`);
    const icsContent = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Suno//Accessible Call Assistant//EN',
      'BEGIN:VEVENT',
      `SUMMARY:${record.outcomeTitle}`,
      `DESCRIPTION:${record.outcomeSummary}`,
      'DTSTART:20261214T153000',
      'DTEND:20261214T160000',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');

    try {
      const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `suno-${record.id}.ics`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      // fallback: state still marks calendar added
      void title;
      void details;
    }

    markCalendarAdded(record.id);
  };

  const handleCallBack = () => {
    setDialNumber(record.contactNumber);
    setDialMode(record.mode === 'ai' ? 'ai' : 'assisted');
    navigate('dialer');
  };

  return (
    <AppShell showNav={false} showMobileHeader={false}>
      <div className="px-page-margin md:px-0 py-gutter-xl md:py-0 flex flex-col gap-gutter-xl">
        {/* Header */}
        <header className="flex items-center gap-gutter-md">
          <button
            type="button"
            onClick={() => navigate('call-history')}
            aria-label={t.backToCallHistoryLabel}
            className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container transition-colors"
          >
            <span className="material-symbols-outlined text-[22px] rtl:rotate-180" aria-hidden="true">
              arrow_back
            </span>
          </button>
          <div className="flex flex-col">
            <h1 className="font-headline text-headline-lg-mobile text-light-on-surface dark:text-dark-on-surface">
              {t.callOutcomeTitle}
            </h1>
            <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
              {record.contactName} · <span dir="ltr">{record.duration}</span>
            </span>
          </div>
        </header>

        {aiError && (
          <div
            role="alert"
            className="rounded-md bg-warning-container dark:bg-dark-tertiary-container border border-warning dark:border-dark-tertiary px-gutter-md py-gutter-sm flex items-center justify-between gap-2"
          >
            <span className="font-body text-body-md text-on-warning-container dark:text-dark-on-tertiary-container">
              {aiError}
            </span>
            <button
              type="button"
              onClick={clearAiError}
              className="font-label text-label-sm text-on-warning-container dark:text-dark-on-tertiary-container underline shrink-0"
            >
              {t.dismissBtn}
            </button>
          </div>
        )}

        <main className="flex flex-col gap-gutter-lg md:grid md:grid-cols-12 md:gap-8">
          <div className="md:col-span-6 flex flex-col gap-gutter-lg">
            {/* Summary Card */}
            <section className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg flex flex-col gap-gutter-sm">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-success-container dark:bg-dark-secondary-container text-on-success-container dark:text-dark-on-secondary-container font-label text-label-sm w-fit">
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  check_circle
                </span>
                {record.badgeText === 'Booked' ? t.goalCompletedBadge : record.badgeText}
              </span>
              <h2 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
                {record.outcomeTitle}
              </h2>
              <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant text-pretty">
                {record.outcomeSummary}
              </p>
            </section>

            {/* Confirmed Commitments */}
            {record.commitments.length > 0 && (
              <section className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
                <h3 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                  {t.confirmedCommitmentsTitle}
                </h3>
                <ul className="flex flex-col gap-gutter-sm">
                  {record.commitments.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-gutter-sm">
                      <span
                        className="material-symbols-outlined text-[20px] text-light-secondary dark:text-dark-secondary shrink-0 mt-0.5"
                        aria-hidden="true"
                      >
                        {item.icon}
                      </span>
                      <span className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">
                        {item.text}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {/* Unresolved & Follow-up Actions */}
            <section className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
              <h3 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                {t.followUpTitle}
              </h3>
              <div className="flex items-start gap-gutter-sm">
                <span
                  className="material-symbols-outlined text-[20px] text-on-warning-container dark:text-dark-on-tertiary-container shrink-0 mt-0.5"
                  aria-hidden="true"
                >
                  info
                </span>
                <span className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {record.followUpNote}
                </span>
              </div>
              <div className="flex gap-gutter-sm">
                <button
                  type="button"
                  onClick={handleAddToCalendar}
                  className={`flex-1 min-h-[48px] px-4 rounded-full font-label text-label-md inline-flex items-center justify-center gap-1.5 transition-colors ${
                    record.calendarAdded
                      ? 'bg-success-container dark:bg-dark-secondary-container text-on-success-container dark:text-dark-on-secondary-container border border-success/30 dark:border-dark-secondary/40'
                      : 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container dark:hover:bg-dark-primary-container dark:hover:text-dark-on-primary-container'
                  }`}
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    {record.calendarAdded ? 'event_available' : 'calendar_add_on'}
                  </span>
                  <span>{record.calendarAdded ? t.addedToCalendarBtn : t.addToCalendarBtn}</span>
                </button>
                <button
                  type="button"
                  onClick={handleCallBack}
                  className="min-h-[48px] px-4 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container font-label text-label-md inline-flex items-center justify-center transition-colors"
                >
                  {t.callBackBtn}
                </button>
              </div>
            </section>
          </div>

          {/* Full Transcript */}
          <section className="md:col-span-6 rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg flex flex-col gap-gutter-md h-fit">
            <h3 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
              {t.fullTranscriptTitle}
            </h3>
            {record.transcript.length === 0 ? (
              <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {t.noTranscriptRecorded}
              </p>
            ) : (
              <div className="flex flex-col gap-gutter-sm text-body-md">
                {record.transcript.map((line, idx) => (
                  <p key={idx} className="text-light-on-surface dark:text-dark-on-surface">
                    <strong
                      className={
                        line.tone === 'primary'
                          ? 'text-light-primary dark:text-dark-primary'
                          : line.tone === 'secondary'
                          ? 'text-light-secondary dark:text-dark-secondary'
                          : 'text-light-on-surface dark:text-dark-on-surface'
                      }
                    >
                      {line.speakerLabel}:
                    </strong>{' '}
                    {((settings.captionScript ?? 'roman') === 'roman' && line.textRoman) || line.text}
                  </p>
                ))}
              </div>
            )}
          </section>
        </main>
      </div>
    </AppShell>
  );
}
