import React, { useMemo, useState } from 'react';
import { AppShell } from '../components/AppShell';
import { useSuno } from '../context/SunoContext';
import { Contact } from '../types/suno';

const KEYPAD_KEYS = [
  { digit: '1', letters: '\u00A0' },
  { digit: '2', letters: 'ABC' },
  { digit: '3', letters: 'DEF' },
  { digit: '4', letters: 'GHI' },
  { digit: '5', letters: 'JKL' },
  { digit: '6', letters: 'MNO' },
  { digit: '7', letters: 'PQRS' },
  { digit: '8', letters: 'TUV' },
  { digit: '9', letters: 'WXYZ' },
  { digit: '*', letters: '' },
  { digit: '0', letters: '+' },
  { digit: '#', letters: '' },
];

/**
 * A phone number as typed, pasted or tapped: digits and the spaces between groups (+92 21 111 911 911),
 * with an optional + at the start. Dashes, dots and brackets in a pasted number become spaces;
 * letters, * and # are dropped. At most 15 digits (the E.164 limit).
 */
function cleanNumber(value: string): string {
  const plus = value.trimStart().startsWith('+');
  const body = value
    .replace(/[-().\/]/g, ' ')
    .replace(/[^\d ]/g, '')
    .replace(/ {2,}/g, ' ')
    .trimStart();
  let digits = 0;
  let out = '';
  for (const ch of body) {
    if (ch !== ' ') {
      if (digits === 15) break;
      digits += 1;
    }
    out += ch;
  }
  return (plus ? '+' : '') + out;
}

export function DialerScreen() {
  const {
    dialNumber,
    setDialNumber,
    dialMode,
    setDialMode,
    contacts,
    startLiveCall,
    setDelegateDraft,
    navigate,
  } = useSuno();

  const [searchQuery, setSearchQuery] = useState('');

  const filteredContacts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return contacts;
    return contacts.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.role.toLowerCase().includes(q)
    );
  }, [contacts, searchQuery]);

  const matchedContact = useMemo(
    () => contacts.find((c) => c.phone.replace(/\s+/g, '') === dialNumber.replace(/\s+/g, '')),
    [contacts, dialNumber]
  );

  const appendDigit = (d: string) => {
    setDialNumber(cleanNumber(dialNumber + d));
  };

  const backspace = () => {
    setDialNumber(dialNumber.slice(0, -1));
  };

  const handleSelectContact = (c: Contact) => {
    setDialNumber(c.phone);
    setDialMode(c.defaultMode);
  };

  const handlePrimaryCallCta = () => {
    const contactName = matchedContact?.name || dialNumber || 'Custom Number';
    if (dialMode === 'ai') {
      setDelegateDraft((prev) => ({
        ...prev,
        recipient: matchedContact ? `${matchedContact.phone} · ${matchedContact.name}` : dialNumber,
        contactName,
        contactNumber: dialNumber,
        task: matchedContact?.defaultTask || prev.task,
      }));
      navigate('delegate');
    } else {
      startLiveCall({
        contactName,
        contactNumber: dialNumber || '+92 300 0000000',
        mode: 'assisted',
      });
    }
  };

  return (
    <AppShell>
      <main className="px-page-margin md:px-0 flex flex-col gap-gutter-lg md:grid md:grid-cols-12 md:gap-8">
        {/* Left: Mode Choice, Display, Numeric Keypad, Primary CTA */}
        <div className="md:col-span-7 flex flex-col gap-gutter-lg">
          {/* Contact search (visible on mobile at top, and mirrored on desktop) */}
          <label className="block md:hidden">
            <span className="sr-only">Search contacts</span>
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
                placeholder="Search contacts or +92 number"
                className="min-h-[48px] w-full rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant ps-11 pe-4 py-3 font-body text-body-md text-light-on-surface dark:text-dark-on-surface placeholder:text-light-outline dark:placeholder:text-dark-outline focus:border-light-primary dark:focus:border-dark-primary focus:ring-2 focus:ring-light-primary/20 dark:focus:ring-dark-primary/20 focus:outline-none"
              />
            </div>
          </label>

          {/* Mode Choice: Assisted vs Autonomous AI */}
          <section
            aria-label="Call mode"
            className="grid grid-cols-2 gap-gutter-sm bg-light-surface-container-low dark:bg-dark-surface-container-low p-1 rounded-full border border-light-outline-variant dark:border-dark-outline-variant"
          >
            <button
              type="button"
              onClick={() => setDialMode('assisted')}
              className={`min-h-[44px] px-3 rounded-full font-label text-label-md flex items-center justify-center gap-1.5 transition-colors ${
                dialMode === 'assisted'
                  ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
              }`}
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                closed_caption
              </span>
              <span>Assisted Call</span>
            </button>
            <button
              type="button"
              onClick={() => setDialMode('ai')}
              className={`min-h-[44px] px-3 rounded-full font-label text-label-md flex items-center justify-center gap-1.5 transition-colors ${
                dialMode === 'ai'
                  ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
              }`}
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                smart_toy
              </span>
              <span>AI Agent</span>
            </button>
          </section>

          {/* Phone number display */}
          <section className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant px-gutter-lg py-gutter-md flex items-center justify-between gap-gutter-sm">
            <div className="flex flex-col flex-1 min-w-0">
              <span className="font-label text-label-sm text-light-secondary dark:text-dark-secondary">
                {dialMode === 'ai' ? 'Autonomous AI agent handles the call' : 'Live captions + typed replies'}
                {matchedContact ? ` · ${matchedContact.name}` : ''}
              </span>
              <input
                type="tel"
                dir="ltr"
                value={dialNumber}
                onChange={(e) => setDialNumber(cleanNumber(e.target.value))}
                inputMode="tel"
                autoComplete="tel"
                aria-label="Phone number"
                className="w-full border-0 bg-transparent p-0 font-mono text-headline-md text-light-on-surface dark:text-dark-on-surface tabular-nums focus:ring-0 focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={backspace}
              aria-label="Delete digit"
              className="inline-flex items-center justify-center w-12 h-12 rounded-full text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container shrink-0"
            >
              <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                backspace
              </span>
            </button>
          </section>

          {/* Numeric Keypad */}
          <section aria-label="Numeric keypad" className="grid grid-cols-3 gap-gutter-md px-2">
            {KEYPAD_KEYS.map((item) => (
              <button
                key={item.digit}
                type="button"
                onClick={() => appendDigit(item.digit)}
                className="min-h-[60px] rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant flex flex-col items-center justify-center hover:bg-light-surface-container dark:hover:bg-dark-surface-container active:scale-95 transition-transform"
              >
                <span className="font-display text-headline-md text-light-on-surface dark:text-dark-on-surface tabular-nums">
                  {item.digit}
                </span>
                {item.letters && (
                  <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {item.letters}
                  </span>
                )}
              </button>
            ))}
          </section>

          {/* Primary Call Action */}
          <button
            type="button"
            onClick={handlePrimaryCallCta}
            className="w-full inline-flex items-center justify-center gap-gutter-sm min-h-14 px-6 py-3 rounded-full bg-light-secondary dark:bg-dark-secondary text-light-on-secondary dark:text-dark-on-secondary font-label text-label-lg hover:opacity-95"
          >
            <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
              {dialMode === 'ai' ? 'smart_toy' : 'call'}
            </span>
            <span>{dialMode === 'ai' ? 'Configure AI Call Task' : 'Call with Suno Captions'}</span>
          </button>
        </div>

        {/* Right: Search & Saved Contacts Directory (visible on search on mobile, always visible on desktop) */}
        <aside
          className={`md:col-span-5 flex flex-col gap-gutter-md ${
            searchQuery.trim() ? 'block' : 'hidden md:flex'
          }`}
        >
          <label className="hidden md:block">
            <span className="sr-only">Search contacts</span>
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
                placeholder="Search contacts or +92 number"
                className="min-h-[48px] w-full rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant ps-11 pe-4 py-3 font-body text-body-md text-light-on-surface dark:text-dark-on-surface placeholder:text-light-outline dark:placeholder:text-dark-outline focus:border-light-primary dark:focus:border-dark-primary focus:ring-2 focus:ring-light-primary/20 dark:focus:ring-dark-primary/20 focus:outline-none"
              />
            </div>
          </label>

          <div className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg flex flex-col gap-gutter-sm">
            <h2 className="font-headline text-headline-sm text-light-on-surface dark:text-dark-on-surface">
              Saved contacts
            </h2>
            {filteredContacts.length === 0 ? (
              <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant py-3">
                No matching contacts. Use the keypad to dial any number.
              </p>
            ) : (
              <div className="flex flex-col gap-gutter-xs">
                {filteredContacts.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => handleSelectContact(c)}
                    className="min-h-[56px] px-3 py-2 rounded-md hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low flex items-center justify-between gap-gutter-sm text-start transition-colors"
                  >
                    <div className="flex items-center gap-gutter-sm min-w-0">
                      <div className="w-10 h-10 rounded-full bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container flex items-center justify-center font-title text-title-md shrink-0">
                        {c.initials}
                      </div>
                      <div className="flex flex-col min-w-0">
                        <span className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface truncate">
                          {c.name}
                        </span>
                        <span dir="ltr" className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                          {c.phone}
                        </span>
                      </div>
                    </div>
                    <span className="font-label text-label-sm text-light-primary dark:text-dark-primary shrink-0">
                      Select
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </aside>
      </main>
    </AppShell>
  );
}
