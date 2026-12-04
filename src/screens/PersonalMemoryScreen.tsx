import React, { useState } from 'react';
import { AppShell } from '../components/AppShell';
import { useSuno } from '../context/SunoContext';

export function PersonalMemoryScreen() {
  const {
    t,
    userName,
    userCity,
    updateIdentity,
    preferences,
    addPreference,
    updatePreference,
    deletePreference,
    memoryChips,
    addMemoryChip,
    askBeforeAddress,
    setAskBeforeAddress,
    askBeforeCnic,
    setAskBeforeCnic,
  } = useSuno();

  const [showAddForm, setShowAddForm] = useState(false);
  const [newItemType, setNewItemType] = useState<'preference' | 'fact'>('preference');
  const [newText, setNewText] = useState('');
  const [newFactLabel, setNewFactLabel] = useState('');
  const [editingPrefId, setEditingPrefId] = useState<string | null>(null);
  const [editingPrefText, setEditingPrefText] = useState('');
  const [editingIdentity, setEditingIdentity] = useState(false);
  const [draftName, setDraftName] = useState(userName);
  const [draftCity, setDraftCity] = useState(userCity);

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newText.trim()) return;
    if (newItemType === 'preference') {
      addPreference(newText.trim());
    } else {
      addMemoryChip(newFactLabel.trim() || newText.trim(), newText.trim());
    }
    setNewText('');
    setNewFactLabel('');
    setShowAddForm(false);
  };

  const handleSaveIdentity = (e: React.FormEvent) => {
    e.preventDefault();
    updateIdentity(draftName.trim() || userName, draftCity.trim() || userCity);
    setEditingIdentity(false);
  };

  return (
    <AppShell>
      <main className="px-page-margin md:px-0 flex flex-col gap-gutter-lg">
        <div className="flex items-center justify-between gap-gutter-sm">
          <div className="flex flex-col">
            <h1 className="font-headline text-headline-lg-mobile text-light-on-surface dark:text-dark-on-surface">
              {t.personalMemoryTitle}
            </h1>
            <span className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {t.personalMemorySub}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="min-h-[44px] px-4 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container dark:hover:bg-dark-primary-container dark:hover:text-dark-on-primary-container font-label text-label-md inline-flex items-center gap-1 shrink-0 transition-colors"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              {showAddForm ? 'close' : 'add'}
            </span>
            <span>{showAddForm ? 'Close' : 'Add'}</span>
          </button>
        </div>

        {showAddForm && (
          <form
            onSubmit={handleAddSubmit}
            className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border-2 border-light-primary dark:border-dark-primary p-gutter-lg flex flex-col gap-gutter-md"
          >
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setNewItemType('preference')}
                className={`min-h-[38px] px-3.5 rounded-full font-label text-label-sm transition-colors ${
                  newItemType === 'preference'
                    ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                    : 'bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface'
                }`}
              >
                Calling preference
              </button>
              <button
                type="button"
                onClick={() => setNewItemType('fact')}
                className={`min-h-[38px] px-3.5 rounded-full font-label text-label-sm transition-colors ${
                  newItemType === 'fact'
                    ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                    : 'bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface'
                }`}
              >
                Memory context fact
              </button>
            </div>

            {newItemType === 'fact' && (
              <input
                type="text"
                value={newFactLabel}
                onChange={(e) => setNewFactLabel(e.target.value)}
                placeholder="Short chip label (e.g. Insurance ID)"
                className="min-h-[44px] rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline dark:border-dark-outline px-3.5 py-2 font-body text-body-md text-light-on-surface dark:text-dark-on-surface placeholder:text-light-outline dark:placeholder:text-dark-outline focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
              />
            )}

            <input
              type="text"
              value={newText}
              onChange={(e) => setNewText(e.target.value)}
              placeholder={
                newItemType === 'preference'
                  ? 'e.g. Prefer female dermatologist when available'
                  : 'e.g. Jubilee Policy #JB-90211'
              }
              className="min-h-[44px] rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline dark:border-dark-outline px-3.5 py-2 font-body text-body-md text-light-on-surface dark:text-dark-on-surface placeholder:text-light-outline dark:placeholder:text-dark-outline focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
            />
            <button
              type="submit"
              className="min-h-[44px] px-5 rounded-full bg-light-secondary dark:bg-dark-secondary text-light-on-secondary dark:text-dark-on-secondary font-label text-label-md w-fit"
            >
              Save to memory
            </button>
          </form>
        )}

        <div className="flex flex-col gap-gutter-lg md:grid md:grid-cols-12 md:gap-8">
          <div className="md:col-span-6 flex flex-col gap-gutter-lg">
            {/* Identity & Languages */}
            <section className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                  Identity &amp; languages
                </h2>
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-success-container dark:bg-dark-secondary-container text-on-success-container dark:text-dark-on-secondary-container font-label text-label-sm">
                    Auto-share allowed
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setDraftName(userName);
                      setDraftCity(userCity);
                      setEditingIdentity((v) => !v);
                    }}
                    aria-label="Edit identity"
                    className="w-8 h-8 rounded-full hover:bg-light-surface-container dark:hover:bg-dark-surface-container flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant transition-colors"
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      edit
                    </span>
                  </button>
                </div>
              </div>

              {editingIdentity ? (
                <form onSubmit={handleSaveIdentity} className="flex flex-col gap-gutter-sm">
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Name
                    </span>
                    <input
                      type="text"
                      value={draftName}
                      onChange={(e) => setDraftName(e.target.value)}
                      className="min-h-[44px] rounded-md border border-light-outline dark:border-dark-outline px-3 py-2 font-body text-body-md bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      City
                    </span>
                    <input
                      type="text"
                      value={draftCity}
                      onChange={(e) => setDraftCity(e.target.value)}
                      className="min-h-[44px] rounded-md border border-light-outline dark:border-dark-outline px-3 py-2 font-body text-body-md bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
                    />
                  </label>
                  <div className="flex gap-2 pt-1">
                    <button
                      type="submit"
                      className="min-h-[40px] px-4 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container dark:hover:bg-dark-primary-container dark:hover:text-dark-on-primary-container font-label text-label-md transition-colors"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingIdentity(false)}
                      className="min-h-[40px] px-4 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-label text-label-md"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              ) : (
                <div className="flex flex-col gap-gutter-sm">
                  <div className="flex justify-between items-center py-1">
                    <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Name
                    </span>
                    <span className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">
                      {userName}
                    </span>
                  </div>
                  <div className="flex justify-between items-center py-1 border-t border-light-outline-variant dark:border-dark-outline-variant">
                    <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      Languages
                    </span>
                    <span className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">
                      English &amp; Urdu
                    </span>
                  </div>
                  <div className="flex justify-between items-center py-1 border-t border-light-outline-variant dark:border-dark-outline-variant">
                    <span className="font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      City
                    </span>
                    <span className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">
                      {userCity}
                    </span>
                  </div>
                </div>
              )}
            </section>

            {/* Saved Context Facts */}
            <section className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
              <h2 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                Saved context chips
              </h2>
              <div className="flex flex-wrap gap-gutter-sm">
                {memoryChips.map((chip) => (
                  <span
                    key={chip.id}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md text-light-on-surface dark:text-dark-on-surface"
                  >
                    {chip.label}
                  </span>
                ))}
              </div>
            </section>
          </div>

          <div className="md:col-span-6 flex flex-col gap-gutter-lg">
            {/* Preferences */}
            <section className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
              <h2 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                Calling preferences
              </h2>
              <ul className="flex flex-col gap-gutter-sm">
                {preferences.map((pref) => (
                  <li
                    key={pref.id}
                    className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-low p-gutter-md flex items-center justify-between gap-gutter-sm"
                  >
                    {editingPrefId === pref.id ? (
                      <div className="flex items-center gap-2 w-full">
                        <input
                          type="text"
                          value={editingPrefText}
                          onChange={(e) => setEditingPrefText(e.target.value)}
                          className="flex-1 min-h-[40px] rounded-md border border-light-outline dark:border-dark-outline px-3 py-1.5 font-body text-body-md bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest text-light-on-surface dark:text-dark-on-surface focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (editingPrefText.trim()) {
                              updatePreference(pref.id, editingPrefText.trim());
                            }
                            setEditingPrefId(null);
                          }}
                          className="min-h-[40px] px-3 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-sm"
                        >
                          Save
                        </button>
                      </div>
                    ) : (
                      <>
                        <span className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">
                          {pref.text}
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingPrefId(pref.id);
                              setEditingPrefText(pref.text);
                            }}
                            aria-label="Edit preference"
                            className="w-9 h-9 rounded-full hover:bg-light-surface-container dark:hover:bg-dark-surface-container flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant transition-colors"
                          >
                            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                              edit
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => deletePreference(pref.id)}
                            aria-label="Delete preference"
                            className="w-9 h-9 rounded-full hover:bg-light-error-container dark:hover:bg-dark-error-container flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-error dark:hover:text-dark-error transition-colors"
                          >
                            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                              delete
                            </span>
                          </button>
                        </div>
                      </>
                    )}
                  </li>
                ))}
              </ul>
            </section>

            {/* Disclosure Permissions */}
            <section className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
              <h2 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                Disclosure permissions
              </h2>

              <label className="flex items-center justify-between gap-gutter-md min-h-[48px] cursor-pointer">
                <div className="flex flex-col">
                  <span className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
                    Ask before sharing home address
                  </span>
                  <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Applies to couriers &amp; clinics
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={askBeforeAddress}
                  onChange={(e) => setAskBeforeAddress(e.target.checked)}
                  className="w-5 h-5 rounded text-light-primary dark:text-dark-primary focus:ring-light-primary dark:focus:ring-dark-primary"
                />
              </label>

              <label className="flex items-center justify-between gap-gutter-md min-h-[48px] border-t border-light-outline-variant dark:border-dark-outline-variant pt-gutter-sm cursor-pointer">
                <div className="flex flex-col">
                  <span className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
                    Ask before sharing CNIC / ID
                  </span>
                  <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Never shared automatically
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={askBeforeCnic}
                  onChange={(e) => setAskBeforeCnic(e.target.checked)}
                  className="w-5 h-5 rounded text-light-primary dark:text-dark-primary focus:ring-light-primary dark:focus:ring-dark-primary"
                />
              </label>
            </section>
          </div>
        </div>
      </main>
    </AppShell>
  );
}
