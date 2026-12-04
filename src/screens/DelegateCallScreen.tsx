import React from 'react';
import { AppShell } from '../components/AppShell';
import { useSuno } from '../context/SunoContext';
import { DelegateLanguage } from '../types/suno';

export function DelegateCallScreen() {
  const {
    goBack,
    delegateDraft,
    setDelegateDraft,
    memoryChips,
    startLiveCall,
    contacts,
    prefillDelegateFromContact,
  } = useSuno();

  const languages: DelegateLanguage[] = ['Urdu + Eng', 'Urdu only', 'English'];

  const toggleMemoryId = (id: string) => {
    setDelegateDraft((prev) => {
      const exists = prev.selectedMemoryIds.includes(id);
      return {
        ...prev,
        selectedMemoryIds: exists
          ? prev.selectedMemoryIds.filter((x) => x !== id)
          : [...prev.selectedMemoryIds, id],
      };
    });
  };

  const handleStartDelegatedCall = () => {
    const raw = delegateDraft.recipient.trim();
    const parts = raw.split('·').map((s) => s.trim());
    const contactNumber = parts[0] || delegateDraft.contactNumber || '+92 21 111 911 911';
    const contactName = parts[1] || delegateDraft.contactName || contactNumber;

    startLiveCall({
      contactName,
      contactNumber,
      mode: 'ai',
      language: delegateDraft.language,
      taskPrompt: delegateDraft.task,
    });
  };

  return (
    <AppShell showNav={false} showMobileHeader={false}>
      <div className="px-page-margin md:px-0 py-gutter-xl md:py-0 flex flex-col justify-between gap-gutter-xl min-h-[calc(100vh-2rem)]">
        <div className="flex flex-col gap-gutter-lg">
          {/* Task Flow Header */}
          <header className="flex items-center gap-gutter-md">
            <button
              type="button"
              onClick={goBack}
              aria-label="Back to Home"
              className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container shrink-0"
            >
              <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                arrow_back
              </span>
            </button>
            <div className="flex flex-col">
              <h1 className="font-headline text-headline-lg-mobile text-light-on-surface dark:text-dark-on-surface">
                Delegate a call
              </h1>
              <span className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Suno AI calls and asks before committing
              </span>
            </div>
          </header>

          <main className="flex flex-col gap-gutter-lg md:grid md:grid-cols-12 md:gap-8">
            <div className="md:col-span-7 flex flex-col gap-gutter-lg">
              {/* Recipient */}
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                  Recipient number or contact
                </span>
                <input
                  type="text"
                  value={delegateDraft.recipient}
                  onChange={(e) => setDelegateDraft((prev) => ({ ...prev, recipient: e.target.value }))}
                  className="min-h-[48px] w-full rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline dark:border-dark-outline px-4 py-3 font-body text-body-md text-light-on-surface dark:text-dark-on-surface focus:border-light-primary dark:focus:border-dark-primary focus:ring-2 focus:ring-light-primary/20 dark:focus:ring-dark-primary/20 focus:outline-none"
                />
              </label>

              {/* Quick recipient pills */}
              <div className="flex gap-gutter-xs overflow-x-auto pb-1">
                {contacts.slice(1, 5).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => prefillDelegateFromContact(c)}
                    className="min-h-[36px] px-3 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm text-light-on-surface dark:text-dark-on-surface whitespace-nowrap hover:border-light-primary dark:hover:border-dark-primary"
                  >
                    {c.name}
                  </button>
                ))}
              </div>

              {/* Natural-language task */}
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                  What should Suno do on this call?
                </span>
                <textarea
                  rows={4}
                  value={delegateDraft.task}
                  onChange={(e) => setDelegateDraft((prev) => ({ ...prev, task: e.target.value }))}
                  className="w-full rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline dark:border-dark-outline px-4 py-3 font-body text-body-md text-light-on-surface dark:text-dark-on-surface focus:border-light-primary dark:focus:border-dark-primary focus:ring-2 focus:ring-light-primary/20 dark:focus:ring-dark-primary/20 focus:outline-none"
                />
              </label>

              {/* Preferred Language */}
              <section className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">
                  Preferred call language
                </span>
                <div className="grid grid-cols-3 gap-gutter-sm">
                  {languages.map((l) => {
                    const active = delegateDraft.language === l;
                    return (
                      <button
                        key={l}
                        type="button"
                        onClick={() => setDelegateDraft((prev) => ({ ...prev, language: l }))}
                        className={`min-h-[48px] rounded-full font-label text-label-md transition-colors ${
                          active
                            ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                            : 'bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant'
                        }`}
                      >
                        {l}
                      </button>
                    );
                  })}
                </div>
              </section>
            </div>

            <div className="md:col-span-5 flex flex-col gap-gutter-lg">
              {/* Personal Context from Memory */}
              <section className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
                <div className="flex items-center justify-between">
                  <h2 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                    Personal context to include
                  </h2>
                  <span className="material-symbols-outlined text-[20px] text-light-primary dark:text-dark-primary" aria-hidden="true">
                    psychology
                  </span>
                </div>
                <div className="flex flex-wrap gap-gutter-sm">
                  {memoryChips.map((chip) => {
                    const checked = delegateDraft.selectedMemoryIds.includes(chip.id);
                    return (
                      <label
                        key={chip.id}
                        className={`inline-flex items-center gap-2 min-h-[40px] px-3 rounded-full font-label text-label-md cursor-pointer transition-colors ${
                          checked
                            ? 'bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container'
                            : 'bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleMemoryId(chip.id)}
                          className="w-4 h-4 rounded text-light-secondary dark:text-dark-secondary focus:ring-light-secondary dark:focus:ring-dark-secondary"
                        />
                        <span>{chip.label}</span>
                      </label>
                    );
                  })}
                </div>
              </section>

              {/* Constraints & Disclosure Permissions */}
              <section className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
                <h2 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                  Guardrails &amp; disclosure
                </h2>

                <label className="flex items-center justify-between gap-gutter-md min-h-[48px] cursor-pointer">
                  <div className="flex flex-col">
                    <span className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
                      Require approval above PKR 2,000
                    </span>
                    <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Agent pauses call and asks you first
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={delegateDraft.requireApprovalAbove2000}
                    onChange={(e) =>
                      setDelegateDraft((prev) => ({ ...prev, requireApprovalAbove2000: e.target.checked }))
                    }
                    className="w-5 h-5 rounded text-light-primary dark:text-dark-primary focus:ring-light-primary dark:focus:ring-dark-primary"
                  />
                </label>

                <label className="flex items-center justify-between gap-gutter-md min-h-[48px] border-t border-light-outline-variant dark:border-dark-outline-variant pt-gutter-sm cursor-pointer">
                  <div className="flex flex-col">
                    <span className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
                      Disclose AI assistant at greeting
                    </span>
                    <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      "Calling via Suno for Bilal Ahmed"
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={delegateDraft.discloseAiGreeting}
                    onChange={(e) =>
                      setDelegateDraft((prev) => ({ ...prev, discloseAiGreeting: e.target.checked }))
                    }
                    className="w-5 h-5 rounded text-light-primary dark:text-dark-primary focus:ring-light-primary dark:focus:ring-dark-primary"
                  />
                </label>
              </section>

              <button
                type="button"
                onClick={handleStartDelegatedCall}
                className="w-full inline-flex items-center justify-center gap-gutter-sm min-h-14 px-6 py-3 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg hover:bg-light-primary-container dark:hover:bg-dark-primary-container dark:hover:text-dark-on-primary-container"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  smart_toy
                </span>
                <span>Start delegated AI call</span>
              </button>
            </div>
          </main>
        </div>
      </div>
    </AppShell>
  );
}
