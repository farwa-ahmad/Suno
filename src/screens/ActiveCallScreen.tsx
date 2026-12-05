import React, { useEffect, useRef, useState } from 'react';
import { AppShell } from '../components/AppShell';
import { DynamicInteractionCard } from '../components/DynamicInteractionCard';
import { formatSeconds, useSuno } from '../context/SunoContext';

/** How long Roman mode waits for a finished line's Roman caption before showing it as heard. */
// A helper line still being written by the captions agent shows nothing (no "…").
const ready = (text?: string): text is string => Boolean(text) && text !== '…';

export function ActiveCallScreen() {
  const {
    t,
    lang,
    activeCall,
    aiLoading,
    aiError,
    clearAiError,
    navigate,
    sendTypedReply,
    requestNextCallerTurn,
    resolveInteractionCard,
    toggleTakeover,
    endActiveCall,
    loadScenarioPreset,
    settings,
  } = useSuno();

  const [replyInput, setReplyInput] = useState('');
  const transcriptEndRef = useRef<HTMLDivElement>(null);
  const logRef = useRef<HTMLElement>(null);
  const followLatest = useRef(true); // the reader is at the newest line, so new lines keep coming into view
  const [newBelow, setNewBelow] = useState(false);
  const lastLine = activeCall?.transcript[activeCall.transcript.length - 1];

  const scrollToLatest = (smooth: boolean) => {
    const log = logRef.current;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)').matches || !smooth ? 'auto' : 'smooth';
    if (log && log.scrollHeight > log.clientHeight + 1) log.scrollTo({ top: log.scrollHeight, behavior: motion });
    else transcriptEndRef.current?.scrollIntoView({ block: 'end', behavior: motion }); // short screens scroll as a page
    followLatest.current = true;
    setNewBelow(false);
  };

  // New captions come into view only if the reader is already at the newest line: someone reading
  // an earlier line isn't pulled away; a "New captions" button appears instead.
  useEffect(() => {
    if (followLatest.current) scrollToLatest(true);
    else setNewBelow(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCall?.transcript.length, lastLine?.textEn, lastLine?.textUr]);

  // A card docking or leaving resizes the chat window: the newest line stays in view.
  useEffect(() => {
    if (!followLatest.current) return;
    const frame = window.requestAnimationFrame(() => scrollToLatest(false));
    return () => window.cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCall?.activeCard?.id]);

  const onLogScroll = () => {
    const log = logRef.current;
    if (!log) return;
    followLatest.current = log.scrollHeight - log.scrollTop - log.clientHeight < 80;
    if (followLatest.current) setNewBelow(false);
  };

  if (!activeCall) {
    return (
      <AppShell>
        <div className="px-page-margin py-gutter-xl flex flex-col items-center justify-center gap-gutter-md text-center min-h-[60vh]">
          <span className="material-symbols-outlined text-[40px] text-light-primary dark:text-dark-primary" aria-hidden="true">
            call
          </span>
          <h1 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
            {t.noActiveCallTitle}
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
            {t.noActiveCallSub}
          </p>
          <div className="flex gap-gutter-sm">
            <button
              type="button"
              onClick={() => navigate('dialer')}
              className="min-h-[48px] px-5 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md hover:bg-light-primary-container dark:hover:bg-dark-primary-container dark:hover:text-dark-on-primary-container transition-colors"
            >
              {t.openDialerBtn}
            </button>
            <button
              type="button"
              onClick={() => loadScenarioPreset('aga_khan')}
              className="min-h-[48px] px-5 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-label text-label-md hover:bg-light-surface-container dark:hover:bg-dark-surface-container transition-colors"
            >
              {t.resumeDemoCallBtn}
            </button>
          </div>
        </div>
      </AppShell>
    );
  }

  const handleSendReply = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = replyInput.trim();
    if (!trimmed || aiLoading) return;
    setReplyInput('');
    await sendTypedReply(trimmed);
  };

  const quickReplies = [t.quickReplySlowly, t.quickReplySms, t.quickReplyThanks];

  const scenarioOptions = [
    ['aga_khan', t.scenarioAgaKhan, 'card-aga-khan'],
    ['daraz_courier', t.scenarioDaraz, 'card-daraz'],
    ['kelectric_input', t.scenarioKelectric, 'card-kelectric'],
    ['memory_disclosure', t.scenarioMemoryCheck, 'card-memory-check'],
    ['urdu_plumber', t.scenarioUrduPlumber, 'card-urdu-plumber'],
  ] as const;

  return (
    <div className="min-h-screen tall:h-dvh tall:min-h-0 tall:overflow-hidden bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface flex flex-col">
      <div className="max-w-[390px] md:max-w-5xl mx-auto w-full flex-1 tall:min-h-0 flex flex-col justify-between pb-6 tall:pb-3 md:px-6 md:py-6 tall:md:py-4">
        {/* Persistent Call Status Header */}
        <header className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border-b md:border md:rounded-lg border-light-outline-variant dark:border-dark-outline-variant px-page-margin pt-gutter-lg pb-gutter-md flex flex-col gap-gutter-sm sticky top-0 md:static z-20">
          <div className="flex items-center justify-between gap-gutter-sm">
            <div className="flex items-center gap-gutter-sm min-w-0">
              <button
                type="button"
                onClick={() => navigate('home')}
                aria-label={t.minimizeToHomeLabel}
                className="w-10 h-10 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container inline-flex items-center justify-center shrink-0 transition-colors"
              >
                <span className="material-symbols-outlined text-[20px] rtl:rotate-180" aria-hidden="true">
                  arrow_back
                </span>
              </button>
              <div className="flex flex-col min-w-0">
                <h1 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface truncate">
                  {activeCall.contactName}
                </h1>
                <span dir="ltr" className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                  {activeCall.contactNumber} · {formatSeconds(activeCall.elapsedSeconds)}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-success-container dark:bg-dark-secondary-container text-on-success-container dark:text-dark-on-secondary-container font-label text-label-sm">
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  graphic_eq
                </span>
                {t.hdCaptionsBadge}
              </span>
            </div>
          </div>

          {/* Prominent Visual Notification: Agent Waiting for Input */}
          {activeCall.isPaused && activeCall.activeCard && (
            <div
              role="status"
              aria-live="assertive"
              className="rounded-md bg-warning-container dark:bg-dark-tertiary-container border border-warning dark:border-dark-tertiary px-gutter-md py-gutter-sm flex items-center justify-between gap-gutter-sm"
            >
              <div className="flex items-center gap-gutter-sm min-w-0">
                <span className="material-symbols-outlined text-[20px] text-on-warning-container dark:text-dark-on-tertiary-container shrink-0" aria-hidden="true">
                  pause_circle
                </span>
                <div className="flex flex-col min-w-0">
                  <span className="font-label text-label-md text-on-warning-container dark:text-dark-on-tertiary-container truncate">
                    {t.agentWaitingTitle}
                  </span>
                  <span className="font-label text-label-sm text-on-warning-container dark:text-dark-on-tertiary-container truncate">
                    {t.agentWaitingSub}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => navigate('human-approval')}
                className="px-2.5 py-1 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest text-on-warning-container dark:text-dark-on-tertiary-container font-label text-label-sm border border-warning/30 dark:border-dark-tertiary/40 shrink-0 hover:opacity-90"
              >
                {t.fullViewBtn}
              </button>
            </div>
          )}

          {/* Scenario switcher bar for testing all 5 Dynamic AI Cards seamlessly */}
          <div className="flex items-center gap-1.5 overflow-x-auto pt-1">
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0">
              {t.cardsBarLabel}
            </span>
            {scenarioOptions.map(([key, label, cardId]) => {
              const isSelected = activeCall.activeCard?.id === cardId;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => loadScenarioPreset(key)}
                  className={`min-h-[30px] px-2.5 rounded-full border font-label text-label-sm whitespace-nowrap shrink-0 transition-colors ${
                    isSelected
                      ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-transparent'
                      : 'bg-light-surface-container-low dark:bg-dark-surface-container-low border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:border-light-primary dark:hover:border-dark-primary hover:bg-light-surface-container dark:hover:bg-dark-surface-container'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </header>

        {/* Main Workspace: 2 columns on desktop, single vertical stream on mobile */}
        <div className="flex-1 tall:min-h-0 flex flex-col md:grid md:grid-cols-12 md:gap-6 md:py-6 tall:md:pt-4 tall:md:pb-0">
          {/* Live Transcript Column: its own scrolling window on tall screens; the card and controls stay put */}
          <main
            ref={logRef}
            onScroll={onLogScroll}
            role="log"
            aria-live="polite"
            aria-label={lang === 'ur' ? 'کال کے کیپشن' : 'Call captions'}
            tabIndex={0}
            className="relative md:col-span-7 px-page-margin md:px-0 py-gutter-lg md:py-0 flex flex-col gap-gutter-md flex-1 tall:min-h-0 tall:overflow-y-auto tall:overscroll-contain focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary dark:focus-visible:outline-dark-primary"
          >
            {aiError && (
              <div
                role="alert"
                className="rounded-md bg-light-error-container dark:bg-dark-error-container border border-light-error/30 dark:border-dark-error/30 p-gutter-md flex items-center justify-between gap-2"
              >
                <span className="font-body text-body-md text-light-on-error-container dark:text-dark-on-error-container">
                  {aiError}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    clearAiError();
                    void requestNextCallerTurn();
                  }}
                  className="px-3 py-1 rounded-full bg-light-error dark:bg-dark-error text-light-on-error dark:text-dark-on-error font-label text-label-sm shrink-0"
                >
                  {t.retryBtn}
                </button>
              </div>
            )}

            {activeCall.transcript.map((entry) => {
              // Each line shows at once, as it was spoken: Urdu in Urdu script, English in English.
              // The translation under it appears when the captions agent has written it.
              if (entry.speaker === 'decision') {
                return (
                  <div
                    key={entry.id}
                    className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-gutter-md py-gutter-sm flex items-center justify-between gap-gutter-sm"
                  >
                    <div className="flex items-center gap-gutter-sm min-w-0">
                      <span className="material-symbols-outlined text-[18px] text-light-secondary dark:text-dark-secondary shrink-0" aria-hidden="true">
                        check_circle
                      </span>
                      <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface truncate">
                        {entry.speakerLabel}
                      </span>
                    </div>
                    <span dir="ltr" className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums shrink-0">
                      {entry.timestamp}
                    </span>
                  </div>
                );
              }

              if (entry.speaker === 'ai' || entry.speaker === 'user') {
                return (
                  <div key={entry.id} className="flex flex-col gap-gutter-xs max-w-[88%] self-end items-end">
                    <span className="font-label text-label-sm text-light-secondary dark:text-dark-secondary flex items-center gap-1">
                      <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                        {entry.speaker === 'ai' ? 'smart_toy' : 'record_voice_over'}
                      </span>
                      {entry.speakerLabel}
                    </span>
                    <div className="rounded-lg rounded-tr-sm bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container border border-light-secondary/20 dark:border-dark-secondary/20 p-gutter-md">
                      {/[\u0600-\u06FF]/.test(entry.textEn) ? (
                        <p className="font-urdu text-body-lg text-pretty text-right" dir="rtl" lang="ur">
                          {entry.textEn}
                        </p>
                      ) : (
                        <p className="font-body text-body-md text-pretty">{entry.textEn}</p>
                      )}
                    </div>
                  </div>
                );
              }

              // Caller turn with bilingual caption (Urdu primary when lang === 'ur')
              // A line leads in the language it was spoken in; otherwise Urdu leads when the app is in Urdu.
              if ((entry.spokenLang === 'ur' || (lang === 'ur' && entry.spokenLang !== 'en')) && ready(entry.textUr)) {
                return (
                  <div key={entry.id} className="flex flex-col gap-gutter-xs max-w-[88%]">
                    <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {entry.speakerLabel}
                    </span>
                    <div className="rounded-lg rounded-tl-sm bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md">
                      <p
                        className="font-urdu text-body-lg text-light-on-surface dark:text-dark-on-surface text-pretty text-right"
                        dir="rtl"
                        lang="ur"
                      >
                        {entry.textUr}
                      </p>
                      {ready(entry.textEn) && (
                        <p
                          dir="ltr"
                          lang="en"
                          className="mt-2 pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant text-left"
                        >
                          {entry.textEn}
                        </p>
                      )}
                    </div>
                  </div>
                );
              }

              return (
                <div key={entry.id} className="flex flex-col gap-gutter-xs max-w-[88%]">
                  <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {entry.speakerLabel}
                  </span>
                  <div className="rounded-lg rounded-tl-sm bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant p-gutter-md">
                    <p className="font-body text-body-lg text-light-on-surface dark:text-dark-on-surface text-pretty">
                      {entry.textEn}
                    </p>
                    {ready(entry.textUr) && (
                      <p
                        className="mt-2 pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant text-right font-urdu"
                        dir="rtl"
                        lang="ur"
                      >
                        {entry.textUr}
                      </p>
                    )}
                  </div>
                </div>
              );
            })}

            {aiLoading && (
              <div className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-gutter-md py-gutter-sm flex items-center gap-gutter-sm">
                <span className="material-symbols-outlined text-[18px] text-light-primary dark:text-dark-primary animate-spin" aria-hidden="true">
                  progress_activity
                </span>
                <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {t.transcribingLabel}
                </span>
              </div>
            )}

            <div ref={transcriptEndRef} />
            {newBelow && (
              <button
                type="button"
                onClick={() => scrollToLatest(true)}
                className="sticky bottom-2 self-center inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md shadow-md"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  arrow_downward
                </span>
                {lang === 'ur' ? 'نئے کیپشن' : 'New captions'}
              </button>
            )}
          </main>

          {/* Right Column on Desktop + Footer Controls on Mobile */}
          {/* On a wide screen the card and the controls stay in view while the transcript scrolls */}
          <aside className="md:col-span-5 flex flex-col justify-between gap-gutter-md shrink-0 md:sticky md:top-6 md:self-start md:max-h-[calc(100vh-3rem)] md:overflow-y-auto tall:md:static tall:md:self-stretch tall:md:max-h-none tall:md:min-h-0">
            {activeCall.activeCard && (
              <div className="px-page-margin md:px-0 pt-gutter-sm md:pt-0 max-h-[45dvh] md:max-h-none overflow-y-auto">
                <DynamicInteractionCard
                  key={`${activeCall.activeCard.id}-${lang}`}
                  card={activeCall.activeCard}
                  disabled={aiLoading}
                  onResolve={(summary, spoken, answer) => void resolveInteractionCard(summary, spoken, answer)}
                />
              </div>
            )}

            {/* Bottom Live Call Controls: Quick replies, Typed input, Takeover, End Call */}
            <footer className="px-page-margin md:px-gutter-lg pt-gutter-md md:pb-gutter-lg border-t md:border md:rounded-lg border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest flex flex-col gap-gutter-md">
              {/* Quick response chips (hidden while a card waits for a decision, to give the card room) */}
              <div className={`${activeCall.activeCard ? 'hidden' : 'flex'} gap-gutter-sm overflow-x-auto pb-1`}>
                {quickReplies.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    disabled={aiLoading}
                    onClick={() => void sendTypedReply(chip)}
                    className="min-h-[40px] px-3.5 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md text-light-on-surface dark:text-dark-on-surface whitespace-nowrap hover:border-light-primary dark:hover:border-dark-primary hover:bg-light-surface-container dark:hover:bg-dark-surface-container disabled:opacity-50 transition-colors"
                  >
                    {chip}
                  </button>
                ))}
                <button
                  type="button"
                  disabled={aiLoading}
                  onClick={() => void requestNextCallerTurn()}
                  className="min-h-[40px] px-3.5 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container border border-light-secondary/30 dark:border-dark-secondary/30 font-label text-label-md text-light-on-secondary-container dark:text-dark-on-secondary-container whitespace-nowrap disabled:opacity-50"
                >
                  {t.nextCallerTurnBtn}
                </button>
              </div>

              {/* Type response to be spoken aloud */}
              <form onSubmit={handleSendReply} className="flex items-center gap-gutter-sm">
                <input
                  type="text"
                  value={replyInput}
                  onChange={(e) => setReplyInput(e.target.value)}
                  placeholder={t.typeReplyPlaceholder}
                  aria-label={t.typeReplyPlaceholder}
                  className="min-h-[48px] flex-1 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline dark:border-dark-outline px-4 py-2.5 font-body text-body-md text-light-on-surface dark:text-dark-on-surface placeholder:text-light-outline dark:placeholder:text-dark-outline focus:border-light-primary dark:focus:border-dark-primary focus:ring-2 focus:ring-light-primary/20 dark:focus:ring-dark-primary/20 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={aiLoading || !replyInput.trim()}
                  aria-label={t.speakReplyLabel}
                  className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container dark:hover:bg-dark-primary-container dark:hover:text-dark-on-primary-container shrink-0 disabled:opacity-50 transition-colors"
                >
                  <span className="material-symbols-outlined text-[20px] rtl:rotate-180" aria-hidden="true">
                    send
                  </span>
                </button>
              </form>

              {/* Takeover & End Call */}
              <div className="grid grid-cols-2 gap-gutter-sm">
                <button
                  type="button"
                  onClick={toggleTakeover}
                  className={`min-h-[48px] px-4 rounded-full font-label text-label-md inline-flex items-center justify-center gap-1.5 border transition-colors ${
                    activeCall.isTakenOver
                      ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-transparent'
                      : 'bg-light-surface-container-low dark:bg-dark-surface-container-low border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-container dark:hover:bg-dark-surface-container'
                  }`}
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    front_hand
                  </span>
                  <span>{activeCall.isTakenOver ? t.resumeAiBtn : t.takeOverCallBtn}</span>
                </button>
                <button
                  type="button"
                  disabled={aiLoading}
                  onClick={() => void endActiveCall()}
                  className="min-h-[48px] px-4 rounded-full bg-light-error dark:bg-dark-error text-light-on-error dark:text-dark-on-error font-label text-label-md inline-flex items-center justify-center gap-1.5 hover:opacity-95 disabled:opacity-50"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    call_end
                  </span>
                  <span>{t.endCallBtn}</span>
                </button>
              </div>
            </footer>
          </aside>
        </div>
      </div>
    </div>
  );
}
