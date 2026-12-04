import React, { useMemo, useState } from 'react';
import { AppShell } from '../components/AppShell';
import { useSuno } from '../context/SunoContext';
import { CallRecord } from '../types/suno';

type HistoryFilter = 'all' | 'ai' | 'assisted' | 'missed';

export function CallHistoryScreen() {
  const { t, callHistory, openCallOutcome, navigate, triggerIncomingCall, contacts } = useSuno();
  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<HistoryFilter>('all');

  const filteredCalls = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return callHistory.filter((call) => {
      if (filter !== 'all' && call.mode !== filter) return false;
      if (!q) return true;
      return (
        call.contactName.toLowerCase().includes(q) ||
        call.contactNumber.toLowerCase().includes(q) ||
        call.shortSummary.toLowerCase().includes(q) ||
        call.outcomeTitle.toLowerCase().includes(q)
      );
    });
  }, [callHistory, filter, searchQuery]);

  const handleCallCardClick = (call: CallRecord) => {
    if (call.mode === 'missed') {
      const matched = contacts.find((c) => c.phone === call.contactNumber);
      triggerIncomingCall(matched);
      navigate('incoming');
      return;
    }
    openCallOutcome(call.id);
  };

  const badgeStyle = (variant: CallRecord['badgeVariant']) => {
    switch (variant) {
      case 'success':
        return 'bg-success-container dark:bg-dark-secondary-container text-on-success-container dark:text-dark-on-secondary-container';
      case 'secondary':
        return 'bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container';
      case 'warning':
        return 'bg-warning-container dark:bg-dark-tertiary-container text-on-warning-container dark:text-dark-on-tertiary-container';
      case 'error':
        return 'bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container';
      default:
        return 'bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant';
    }
  };

  const directionIcon = (call: CallRecord) => {
    if (call.direction === 'missed') return { icon: 'call_missed', color: 'text-light-error dark:text-dark-error' };
    if (call.direction === 'incoming')
      return { icon: 'call_received', color: 'text-light-secondary dark:text-dark-secondary' };
    return { icon: 'call_made', color: 'text-light-primary dark:text-dark-primary' };
  };

  return (
    <AppShell>
      <main className="px-page-margin md:px-0 flex flex-col gap-gutter-lg">
        <h1 className="font-headline text-headline-lg-mobile text-light-on-surface dark:text-dark-on-surface">
          {t.callHistoryTitle}
        </h1>

        {/* Search */}
        <label className="block max-w-xl">
          <span className="sr-only">Search calls</span>
          <div className="relative flex items-center">
            <span
              className="material-symbols-outlined text-[20px] text-light-on-surface-variant dark:text-dark-on-surface-variant absolute start-3.5 pointer-events-none"
              aria-hidden="true"
            >
              search
            </span>
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search transcripts, callers, numbers"
              className="min-h-[48px] w-full rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant ps-11 pe-4 py-3 font-body text-body-md text-light-on-surface dark:text-dark-on-surface placeholder:text-light-outline dark:placeholder:text-dark-outline focus:border-light-primary dark:focus:border-dark-primary focus:ring-2 focus:ring-light-primary/20 dark:focus:ring-dark-primary/20 focus:outline-none"
            />
          </div>
        </label>

        {/* Filter Chips */}
        <div className="flex gap-gutter-sm overflow-x-auto pb-1" role="group" aria-label="Filter calls">
          {(
            [
              ['all', 'All'],
              ['ai', 'AI Delegated'],
              ['assisted', 'Assisted'],
              ['missed', 'Missed'],
            ] as const
          ).map(([key, label]) => {
            const active = filter === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                  className={`min-h-[40px] px-4 rounded-full font-label text-label-md whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                    : 'bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        {/* Call List */}
        {filteredCalls.length === 0 ? (
          <div className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant p-gutter-xl text-center flex flex-col items-center gap-gutter-sm">
            <span className="material-symbols-outlined text-[32px] text-light-on-surface-variant dark:text-dark-on-surface-variant" aria-hidden="true">
              history
            </span>
            <p className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
              No calls match your filter
            </p>
            <button
              type="button"
              onClick={() => {
                setFilter('all');
                setSearchQuery('');
              }}
              className="min-h-[40px] px-4 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container font-label text-label-md transition-colors"
            >
              Reset filters
            </button>
          </div>
        ) : (
          <section className="flex flex-col gap-gutter-sm md:grid md:grid-cols-2 md:gap-gutter-md">
            {filteredCalls.map((call) => {
              const dir = directionIcon(call);
              return (
                <button
                  key={call.id}
                  type="button"
                  onClick={() => handleCallCardClick(call)}
                  className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex flex-col gap-gutter-sm hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low text-start transition-colors"
                >
                  <div className="flex items-start justify-between gap-gutter-sm w-full">
                    <div className="flex items-center gap-gutter-sm min-w-0">
                      <span className={`material-symbols-outlined text-[20px] shrink-0 ${dir.color}`} aria-hidden="true">
                        {dir.icon}
                      </span>
                      <div className="flex flex-col min-w-0">
                        <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface truncate">
                          {call.contactName}
                        </span>
                        <span className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                          {call.timestampLabel}
                          {call.duration !== '00:00' ? ` · ${call.duration}` : ''}
                        </span>
                      </div>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-label text-label-sm shrink-0 ${badgeStyle(
                        call.badgeVariant
                      )}`}
                    >
                      <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                        {call.badgeIcon}
                      </span>
                      {call.badgeText}
                    </span>
                  </div>
                  <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {call.shortSummary}
                  </p>
                </button>
              );
            })}
          </section>
        )}
      </main>
    </AppShell>
  );
}
