import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  SEED_CALL_HISTORY,
  SEED_CONTACTS,
  SEED_MEMORY_CHIPS,
  SEED_PREFERENCES,
  SEED_SETTINGS,
  createInitialAgaKhanCall,
  createScenarioCall,
  getPresetCards,
} from '../data/seedData';
import { TRANSLATIONS, Translations } from '../data/translations';
import { PWAInstallState, shouldOfferInstall, usePWAInstall } from '../hooks/usePWAInstall';
import { api, getConfig, initAuth, numberKey, prettyNumber, streamUrl } from '../lib/api';
import { allowFlashlight, attention, startRinging, stopRinging } from '../lib/alerts';
import { syncPush } from '../lib/push';
import { cardFromQuestion, QuestionEvent } from '../lib/cards';
import {
  ActiveCallSession,
  CallMode,
  CallRecord,
  CallingPreference,
  CardAnswer,
  Contact,
  DelegateLanguage,
  DynamicInteractionCard,
  LanguageCode,
  MemoryContextChip,
  ScreenId,
  SunoSettings,
  TranscriptEntry,
} from '../types/suno';

export function formatSeconds(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60)
    .toString()
    .padStart(2, '0');
  const secs = (totalSeconds % 60).toString().padStart(2, '0');
  return `${mins}:${secs}`;
}

/**
 * Numbers in the seeded demo data only ever get practice calls (Gemini plays the other person):
 * some of them belong to real businesses. Any other number places a real phone call.
 */
const PRACTICE_NUMBERS = new Set(
  [
    ...SEED_CONTACTS.map((c) => c.phone),
    ...SEED_CALL_HISTORY.map((c) => c.contactNumber),
    '+92 21 111 911 911',
    '+92 300 0000000',
  ].map(numberKey)
);

export function isPracticeNumber(raw: string): boolean {
  const key = numberKey(raw);
  return !key || PRACTICE_NUMBERS.has(key);
}

const TERMINAL_STATUSES = new Set(['ended', 'completed', 'failed', 'busy', 'no-answer', 'canceled']);

interface IncomingCallState {
  active: boolean;
  contactName: string;
  contactNumber: string;
  initials: string;
  city: string;
  languages: string;
  role: string;
}

interface DelegateDraft {
  recipient: string;
  contactName: string;
  contactNumber: string;
  task: string;
  language: DelegateLanguage;
  selectedMemoryIds: string[];
  requireApprovalAbove2000: boolean;
  discloseAiGreeting: boolean;
}

interface PersistedState {
  isAuthenticated: boolean;
  userName: string;
  userPhone: string;
  userCity: string;
  lang: LanguageCode;
  theme: 'light' | 'dark';
  contacts: Contact[];
  callHistory: CallRecord[];
  memoryChips: MemoryContextChip[];
  preferences: CallingPreference[];
  askBeforeAddress: boolean;
  askBeforeCnic: boolean;
  settings: SunoSettings;
}

/** The per-user profile the backend keeps (Firestore users/{uid}). */
interface ServerProfile {
  name?: string;
  phone?: string;
  city?: string;
  memory?: MemoryContextChip[];
  preferences?: CallingPreference[];
  contacts?: Contact[];
  ask_before_address?: boolean;
  ask_before_cnic?: boolean;
  settings?: Partial<SunoSettings>;
  lang?: string;
  theme?: string;
  onboarded?: boolean;
}

// Backend call events (see backend/app/events.py).
interface CallEvent {
  id: string;
  type: string;
  ts?: string;
  [key: string]: unknown;
}

const STORAGE_KEY = 'suno_app_state_v1';

function loadInitialState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedState>;
      return {
        isAuthenticated: parsed.isAuthenticated ?? false,
        userName: parsed.userName ?? 'Bilal Ahmed',
        userPhone: parsed.userPhone ?? '+92 300 8249103',
        userCity: parsed.userCity ?? 'Karachi (Clifton Block 4)',
        lang: parsed.lang === 'ur' ? 'ur' : 'en',
        theme: parsed.theme === 'dark' ? 'dark' : 'light',
        contacts: parsed.contacts ?? SEED_CONTACTS,
        callHistory: parsed.callHistory ?? SEED_CALL_HISTORY,
        memoryChips: parsed.memoryChips ?? SEED_MEMORY_CHIPS,
        preferences: parsed.preferences ?? SEED_PREFERENCES,
        askBeforeAddress: parsed.askBeforeAddress ?? true,
        askBeforeCnic: parsed.askBeforeCnic ?? true,
        settings: { ...SEED_SETTINGS, ...(parsed.settings ?? {}) },
      };
    }
  } catch {
    // ignore storage errors
  }

  const prefersDark =
    typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches;

  return {
    isAuthenticated: false,
    userName: 'Bilal Ahmed',
    userPhone: '+92 300 8249103',
    userCity: 'Karachi (Clifton Block 4)',
    lang: 'en',
    theme: prefersDark ? 'dark' : 'light',
    contacts: SEED_CONTACTS,
    callHistory: SEED_CALL_HISTORY,
    memoryChips: SEED_MEMORY_CHIPS,
    preferences: SEED_PREFERENCES,
    askBeforeAddress: true,
    askBeforeCnic: true,
    settings: SEED_SETTINGS,
  };
}

function initialsOf(name: string): string {
  const parts = name.replace(/[^\p{L}\s]/gu, ' ').trim().split(/\s+/).filter(Boolean);
  return (parts.slice(0, 2).map((p) => p[0]).join('') || '?').toUpperCase();
}

/** Replaces entries with the same id (events can arrive again when a stream reconnects), appends new ones. */
function upsertEntries(list: TranscriptEntry[], entries: TranscriptEntry[]): TranscriptEntry[] {
  if (entries.length === 0) return list;
  const next = [...list];
  for (const entry of entries) {
    const index = next.findIndex((e) => e.id === entry.id);
    if (index >= 0) next[index] = entry;
    else next.push(entry);
  }
  return next;
}

/** Real call records from the backend come first; seeded and practice records stay below them. */
function mergeRecords(server: CallRecord[], local: CallRecord[]): CallRecord[] {
  const ids = new Set(server.map((r) => r.id));
  return [...server, ...local.filter((r) => !ids.has(r.id) && !r.real)];
}

/** Picks the English or Urdu text for a label, by the app's language. */
const pick = (lang: LanguageCode, en: string, ur: string) => (lang === 'ur' ? ur : en);

/** The language a voice persona starts calls in: Tariq and Sana speak English first, the others Urdu. */
function personaLanguage(persona: string | undefined): DelegateLanguage {
  return /^\s*(tariq|sana)\b/i.test(persona ?? '') ? 'English' : 'Urdu + Eng';
}

/** Applies one backend event to the live call shown on screen. */
function applyCallEvent(prev: ActiveCallSession, ev: CallEvent, lang: LanguageCode = 'en'): ActiveCallSession {
  const time = formatSeconds(prev.elapsedSeconds);
  switch (ev.type) {
    case 'status': {
      const status = String(ev.status);
      const labels: Record<string, string> = {
        ringing: pick(lang, `Ringing ${prev.contactName}…`, `${prev.contactName} کو گھنٹی جا رہی ہے…`),
        connected:
          prev.mode === 'ai' && !prev.isTakenOver
            ? pick(lang, 'Suno AI connected · Disclosed assistant greeting', 'سُنو اے آئی منسلک · اے آئی تعارف کروا دیا گیا')
            : pick(lang, 'Live Urdu & English captions active', 'اردو اور انگریزی براہِ راست کیپشنز فعال ہیں'),
        failed: pick(lang, 'The call could not be placed', 'کال نہیں مل سکی'),
        busy: pick(lang, 'The line was busy', 'لائن مصروف تھی'),
        'no-answer': pick(lang, 'Nobody answered', 'کسی نے کال نہیں اٹھائی'),
        canceled: pick(lang, 'Call cancelled', 'کال منسوخ کر دی گئی'),
        ended: pick(lang, 'Call ended', 'کال ختم ہو گئی'),
      };
      const label = labels[status];
      const connectedAt = status === 'connected' && ev.ts ? Date.parse(String(ev.ts)) : NaN;
      return {
        ...prev,
        status,
        elapsedSeconds: Number.isFinite(connectedAt)
          ? Math.max(0, Math.round((Date.now() - connectedAt) / 1000))
          : prev.elapsedSeconds,
        lastHeardQuote: status === 'connected' && prev.status !== 'connected'
            ? pick(lang, 'Call connected. Listening for live speech...', 'کال منسلک ہو گئی۔ براہِ راست گفتگو سنی جا رہی ہے...')
            : prev.lastHeardQuote,
        transcript: label
          ? upsertEntries(prev.transcript, [
              { id: `ev-${ev.id}`, speaker: 'decision', speakerLabel: label, timestamp: time, textEn: label },
            ])
          : prev.transcript,
      };
    }
    case 'transcript': {
      const role = String(ev.role);
      const speaker: TranscriptEntry['speaker'] = role === 'caller' ? 'caller' : role === 'agent' ? 'ai' : 'user';
      const id = `t-${ev.turn_id}`;
      const existing = prev.transcript.find((e) => e.id === id);
      const stamp = existing?.timestamp ?? time;
      const text = String(ev.text ?? '');
      // The backend writes Urdu in Urdu script; such a caller line leads in Urdu, as it was spoken.
      const spokenUrdu = speaker === 'caller' && /[\u0600-\u06FF]/.test(text);
      const finalAt = ev.final ? existing?.finalAt ?? Date.now() : existing?.finalAt;
      const speakerLabel =
        speaker === 'caller'
          ? `${prev.contactName} · ${stamp}`
          : speaker === 'ai'
          ? `${pick(lang, 'Suno AI (Spoken aloud)', 'سُنو اے آئی (بلند آواز میں)')} · ${stamp}`
          : `${pick(lang, 'You (Spoken aloud)', 'آپ (بلند آواز میں)')} · ${stamp}`;
      return {
        ...prev,
        lastHeardQuote: speaker === 'caller' && text ? `"${text}"` : prev.lastHeardQuote,
        transcript: upsertEntries(prev.transcript, [
          spokenUrdu
            ? { id, speaker, speakerLabel, timestamp: stamp, spokenLang: 'ur', textUr: text, textEn: existing?.spokenLang === 'ur' ? existing.textEn : '…', textRoman: existing?.textRoman, finalAt }
            : { id, speaker, speakerLabel, timestamp: stamp, spokenLang: existing?.spokenLang, textEn: speaker === 'ai' ? `"${text}"` : text, textUr: existing?.textUr, textRoman: existing?.textRoman, finalAt },
        ]),
      };
    }
    case 'caption': {
      // English + Urdu-script captions of a finished line, from the captions agent.
      const id = `t-${ev.turn_id}`;
      const en = String(ev.en ?? '');
      const ur = String(ev.ur ?? '');
      const roman = String(ev.roman ?? '');
      const code = typeof ev.lang === 'string' ? ev.lang : '';
      const originalRaw = String(ev.original ?? '');
      // Lines in right-to-left scripts (Urdu, Pashto, Sindhi, Arabic, Persian) lead like Urdu; others like English.
      const spoken: 'ur' | 'en' | undefined = !code
        ? undefined
        : code !== 'en' && /[\u0600-\u06FF]/.test(originalRaw || ur)
        ? 'ur'
        : 'en';
      // The line as it was spoken (Urdu in Urdu script); the other language is only the helper line.
      const original = originalRaw || (spoken === 'en' ? en : spoken === 'ur' ? ur : '');
      return {
        ...prev,
        lastHeardQuote: ev.role === 'caller' && (original || en) ? `"${original || en}"` : prev.lastHeardQuote,
        transcript: prev.transcript.map((entry) => {
          if (entry.id !== id) return entry;
          const e = roman ? { ...entry, textRoman: roman } : entry;
          if (!spoken) return { ...e, textEn: en ? (e.speaker === 'ai' ? `"${en}"` : en) : e.textEn, textUr: ur || e.textUr };
          if (e.speaker === 'ai') return { ...e, spokenLang: spoken, textEn: original ? `"${original}"` : e.textEn, textUr: ur || e.textUr };
          return spoken === 'ur'
            ? { ...e, spokenLang: spoken, textUr: original || e.textUr, textEn: en || e.textEn }
            : { ...e, spokenLang: spoken, textEn: original || e.textEn, textUr: ur || e.textUr };
        }),
      };
    }
    case 'relay': {
      const en = String(ev.message_en ?? '');
      const ur = String(ev.message_ur ?? '');
      if (!en) return prev;
      return {
        ...prev,
        transcript: upsertEntries(prev.transcript, [
          { id: `ev-${ev.id}`, speaker: 'decision', speakerLabel: pick(lang, en, ur || en), timestamp: time, textEn: en, textUr: ur || undefined },
        ]),
      };
    }
    case 'question': {
      const lastHeard = prev.lastHeardQuote.startsWith('"') ? prev.lastHeardQuote : undefined;
      return { ...prev, isPaused: true, activeCard: cardFromQuestion(ev as unknown as QuestionEvent, lastHeard) };
    }
    case 'question_resolved': {
      if (prev.activeCard?.questionId !== ev.question_id) return prev;
      const timedOut = ev.answered_by === 'timeout';
      return {
        ...prev,
        isPaused: false,
        activeCard: null,
        transcript: timedOut
          ? upsertEntries(prev.transcript, [
              { id: `ev-${ev.id}`, speaker: 'decision', speakerLabel: pick(lang, 'No reply in time · Suno carried on', 'وقت پر جواب نہیں آیا · سُنو نے بات جاری رکھی'), timestamp: time, textEn: pick(lang, 'No reply in time', 'وقت پر جواب نہیں آیا') },
            ])
          : prev.transcript,
      };
    }
    case 'takeover':
      return { ...prev, isTakenOver: Boolean(ev.on), mode: ev.on ? 'assisted' : 'ai' };
    default:
      return prev;
  }
}

interface SunoContextValue {
  screen: ScreenId;
  navigate: (screen: ScreenId) => void;
  goBack: () => void;
  t: Translations;
  lang: LanguageCode;
  setLang: (lang: LanguageCode) => void;
  theme: 'light' | 'dark';
  setTheme: (theme: 'light' | 'dark') => void;
  isAuthenticated: boolean;
  signIn: (name: string, phone: string) => void;
  userName: string;
  userPhone: string;
  userCity: string;
  updateIdentity: (name: string, city: string) => void;
  contacts: Contact[];
  incomingCall: IncomingCallState;
  dismissIncomingCall: () => void;
  declineIncomingCall: () => void;
  triggerIncomingCall: (contact?: Contact) => void;
  dialNumber: string;
  setDialNumber: (val: string) => void;
  dialMode: CallMode;
  setDialMode: (mode: CallMode) => void;
  delegateDraft: DelegateDraft;
  setDelegateDraft: React.Dispatch<React.SetStateAction<DelegateDraft>>;
  prefillDelegateFromContact: (contact: Contact) => void;
  activeCall: ActiveCallSession | null;
  aiLoading: boolean;
  aiError: string | null;
  clearAiError: () => void;
  startLiveCall: (params: {
    contactName: string;
    contactNumber: string;
    mode: CallMode;
    language?: DelegateLanguage;
    taskPrompt?: string;
    presetKey?: 'aga_khan' | 'daraz_courier' | 'kelectric_input' | 'memory_disclosure' | 'urdu_plumber';
  }) => void;
  loadScenarioPreset: (
    presetKey: 'aga_khan' | 'daraz_courier' | 'kelectric_input' | 'memory_disclosure' | 'urdu_plumber'
  ) => void;
  sendTypedReply: (text: string) => Promise<void>;
  requestNextCallerTurn: (actionNote?: string) => Promise<void>;
  resolveInteractionCard: (summary: string, spokenInstruction?: string, answer?: CardAnswer) => Promise<void>;
  /** Called when the user turns an alert switch on: asks for notifications (and the camera light), shows a sample. */
  enableAlerts: (options: { flash?: boolean }) => void;
  /** Settings > Test alerts: a 4-second ring and a real test notification. */
  testAlerts: () => Promise<'sent' | 'no-push'>;
  toggleTakeover: () => void;
  endActiveCall: () => Promise<void>;
  speakTextAloud: (text: string, isUrdu?: boolean) => void;
  callHistory: CallRecord[];
  selectedOutcomeId: string;
  openCallOutcome: (callId: string) => void;
  markCalendarAdded: (callId: string) => void;
  memoryChips: MemoryContextChip[];
  toggleMemoryChipDefault: (id: string) => void;
  addMemoryChip: (label: string, value: string) => void;
  preferences: CallingPreference[];
  addPreference: (text: string) => void;
  updatePreference: (id: string, text: string) => void;
  deletePreference: (id: string) => void;
  askBeforeAddress: boolean;
  setAskBeforeAddress: (v: boolean) => void;
  askBeforeCnic: boolean;
  setAskBeforeCnic: (v: boolean) => void;
  settings: SunoSettings;
  updateSettings: (patch: Partial<SunoSettings>) => void;
  resetAllData: () => void;
  pwa: PWAInstallState;
}

const SunoContext = createContext<SunoContextValue | null>(null);

export function SunoProvider({ children }: { children: React.ReactNode }) {
  const initial = useMemo(() => loadInitialState(), []);

  const [screen, setScreen] = useState<ScreenId>(initial.isAuthenticated ? 'home' : 'onboarding');
  const [historyStack, setHistoryStack] = useState<ScreenId[]>([]);
  const pwa = usePWAInstall();

  const [isAuthenticated, setIsAuthenticated] = useState(initial.isAuthenticated);
  const [userName, setUserName] = useState(initial.userName);
  const [userPhone, setUserPhone] = useState(initial.userPhone);
  const [userCity, setUserCity] = useState(initial.userCity);
  const [lang, setLangState] = useState<LanguageCode>(initial.lang);
  // Real-call event streams outlive renders; they read the current language from here.
  const langRef = useRef(lang);
  langRef.current = lang;
  const [theme, setThemeState] = useState<'light' | 'dark'>(initial.theme);

  const [contacts, setContacts] = useState<Contact[]>(initial.contacts);
  const [callHistory, setCallHistory] = useState<CallRecord[]>(initial.callHistory);
  const [selectedOutcomeId, setSelectedOutcomeId] = useState<string>(initial.callHistory[0]?.id ?? 'call-aga-khan');

  const [memoryChips, setMemoryChips] = useState<MemoryContextChip[]>(initial.memoryChips);
  const [preferences, setPreferences] = useState<CallingPreference[]>(initial.preferences);
  const [askBeforeAddress, setAskBeforeAddress] = useState(initial.askBeforeAddress);
  const [askBeforeCnic, setAskBeforeCnic] = useState(initial.askBeforeCnic);
  const [settings, setSettings] = useState<SunoSettings>(initial.settings);

  const [incomingCall, setIncomingCall] = useState<IncomingCallState>({
    active: true,
    contactName: 'Zainab (Sister)',
    contactNumber: '+92 321 4458920',
    initials: 'ZA',
    city: 'Karachi',
    languages: 'Urdu & English',
    role: 'Saved contact',
  });

  const [dialNumber, setDialNumber] = useState('+92 21 111 911 911');
  const [dialMode, setDialMode] = useState<CallMode>('assisted');

  const [delegateDraft, setDelegateDraft] = useState<DelegateDraft>({
    recipient: '+92 21 111 911 911 · Aga Khan Hospital',
    contactName: 'Aga Khan Hospital',
    contactNumber: '+92 21 111 911 911',
    task: 'Book a dermatology follow-up with Dr. Tariq Mahmood for Thursday afternoon after 2:00 PM. Confirm consultation fee before booking.',
    language: 'Urdu + Eng',
    selectedMemoryIds: ['mem-name', 'mem-mr'],
    requireApprovalAbove2000: true,
    discloseAiGreeting: true,
  });

  const [activeCall, setActiveCall] = useState<ActiveCallSession | null>(() => createInitialAgaKhanCall(initial.lang));
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [serverReady, setServerReady] = useState(false);

  const activeCallRef = useRef(activeCall);
  activeCallRef.current = activeCall;
  const screenRef = useRef(screen);
  screenRef.current = screen;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const contactsRef = useRef(contacts);
  contactsRef.current = contacts;

  // Real calls: the open event stream, the incoming call waiting for an answer, calls already wrapped up.
  const callStreamRef = useRef<EventSource | null>(null);
  const pendingIncomingRef = useRef<{ callId: string; number: string } | null>(null);
  const finishedCallsRef = useRef<Set<string>>(new Set());
  const finishTimersRef = useRef<Map<string, number>>(new Map());

  // Sync HTML dir, lang, and dark class
  useEffect(() => {
    document.documentElement.setAttribute('dir', lang === 'ur' ? 'rtl' : 'ltr');
    document.documentElement.setAttribute('lang', lang);
  }, [lang]);

  useEffect(() => {
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [theme]);

  // Persist user data on this device (fast start, works offline)
  useEffect(() => {
    try {
      const payload: PersistedState = {
        isAuthenticated,
        userName,
        userPhone,
        userCity,
        lang,
        theme,
        contacts,
        callHistory,
        memoryChips,
        preferences,
        askBeforeAddress,
        askBeforeCnic,
        settings,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore storage errors
    }
  }, [
    isAuthenticated,
    userName,
    userPhone,
    userCity,
    lang,
    theme,
    contacts,
    callHistory,
    memoryChips,
    preferences,
    askBeforeAddress,
    askBeforeCnic,
    settings,
  ]);

  // Live call duration timer
  useEffect(() => {
    if (!activeCall) return;
    if (screen !== 'active-call' && screen !== 'human-approval') return;

    const timer = window.setInterval(() => {
      setActiveCall((prev) => (prev ? { ...prev, elapsedSeconds: prev.elapsedSeconds + 1 } : null));
    }, 1000);

    return () => window.clearInterval(timer);
  }, [activeCall?.id, screen]);

  // The voice persona sets the default call language (Tariq starts in English); a call can still change it.
  useEffect(() => {
    setDelegateDraft((prev) => ({ ...prev, language: personaLanguage(settings.voicePersona) }));
  }, [settings.voicePersona]);

  const navigate = useCallback(
    (next: ScreenId) => {
      setHistoryStack((prev) => [...prev.slice(-10), screen]);
      setScreen(next);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [screen]
  );

  const goBack = useCallback(() => {
    setHistoryStack((prev) => {
      if (prev.length === 0) {
        setScreen('home');
        return prev;
      }
      const target = prev[prev.length - 1];
      setScreen(target);
      return prev.slice(0, -1);
    });
  }, []);

  const setLang = useCallback((nextLang: LanguageCode) => {
    setLangState(nextLang);
    setActiveCall((prev) => {
      if (!prev || !prev.activeCard) return prev;
      const cards = getPresetCards(nextLang);
      const keyByCardId: Record<string, keyof typeof cards> = {
        'card-aga-khan': 'aga_khan',
        'card-daraz': 'daraz_courier',
        'card-kelectric': 'kelectric_input',
        'card-memory-check': 'memory_disclosure',
        'card-urdu-plumber': 'urdu_plumber',
      };
      const presetKey = keyByCardId[prev.activeCard.id];
      if (!presetKey) return prev;
      const localized =
        presetKey === 'aga_khan'
          ? createInitialAgaKhanCall(nextLang)
          : createScenarioCall(
              presetKey as 'daraz_courier' | 'kelectric_input' | 'memory_disclosure' | 'urdu_plumber',
              nextLang
            );
      return {
        ...prev,
        contactName: localized.contactName,
        lastHeardQuote: localized.lastHeardQuote,
        activeCard: cards[presetKey],
      };
    });
  }, []);

  const setTheme = useCallback((nextTheme: 'light' | 'dark') => {
    setThemeState(nextTheme);
  }, []);

  /** Vibrates when the user's attention is needed (Settings > strong vibration). */
  /** The agent needs the user: three strong buzzes and a screen pulse (each per its Settings switch). */
  const alertUser = useCallback(() => {
    attention({ vibrate: settingsRef.current.strongVibrationPause, flash: settingsRef.current.cameraFlashAlert });
  }, []);

  // Push notifications reach a locked phone; the app's public push key comes from /api/config.
  const pushKeyRef = useRef('');

  /** Settings > Test alerts: rings for 4 s (flash, vibration, pulses) and sends a real test notification. */
  const testAlerts = useCallback(async (): Promise<'sent' | 'no-push'> => {
    const subscribed = syncPush(pushKeyRef.current, true); // first: the permission prompt needs the tap
    if (settingsRef.current.cameraFlashAlert) void allowFlashlight();
    startRinging({ flash: settingsRef.current.cameraFlashAlert });
    window.setTimeout(stopRinging, 4000);
    if (!(await subscribed)) return 'no-push';
    try {
      const result = await api<{ sent: number }>('/api/push/test', { method: 'POST' });
      return result.sent > 0 ? 'sent' : 'no-push';
    } catch {
      return 'no-push';
    }
  }, []);

  /** Turning an alert on (a tap) asks for notifications and, for flash alerts, the camera light, then shows a sample. */
  const enableAlerts = useCallback((options: { flash?: boolean }) => {
    void syncPush(pushKeyRef.current, true); // first: the permission prompt needs the tap
    if (options.flash) void allowFlashlight();
    attention({ vibrate: true, flash: Boolean(options.flash) });
  }, []);

  // --- Account data (per user, kept by the backend) ------------------------------------

  const refreshRecords = useCallback(async () => {
    try {
      const records = await api<CallRecord[]>('/api/records');
      setCallHistory((prev) => mergeRecords(records, prev));
    } catch {
      // offline: keep what's on the device
    }
  }, []);

  const refreshUsage = useCallback(async () => {
    try {
      const usage = await api<{ minutes_this_month: number }>('/api/usage');
      setSettings((prev) => ({ ...prev, monthlyMinutesUsed: usage.minutes_this_month }));
    } catch {
      // ignore
    }
  }, []);

  // Sign in (anonymous Firebase account), then load this account's data, or save this device's data to it.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await initAuth();
        const profile = await api<ServerProfile>('/api/profile');
        if (cancelled) return;
        if (profile.onboarded) {
          setIsAuthenticated(true);
          if (profile.name) setUserName(profile.name);
          if (profile.phone) setUserPhone(profile.phone);
          if (profile.city) setUserCity(profile.city);
          if (profile.memory?.length) setMemoryChips(profile.memory);
          if (profile.preferences) setPreferences(profile.preferences);
          if (profile.contacts?.length) setContacts(profile.contacts);
          if (typeof profile.ask_before_address === 'boolean') setAskBeforeAddress(profile.ask_before_address);
          if (typeof profile.ask_before_cnic === 'boolean') setAskBeforeCnic(profile.ask_before_cnic);
          if (profile.settings) setSettings((prev) => ({ ...prev, ...profile.settings }));
          if (profile.lang === 'en' || profile.lang === 'ur') setLangState(profile.lang);
          if (profile.theme === 'light' || profile.theme === 'dark') setThemeState(profile.theme);
          setScreen((current) => (current === 'onboarding' ? 'home' : current));
        }
        setServerReady(true);
        getConfig()
          .then((config) => {
            pushKeyRef.current = config.push_public_key ?? '';
            return syncPush(pushKeyRef.current); // keeps this device registered; never prompts here
          })
          .catch(() => undefined);
        await Promise.all([refreshRecords(), refreshUsage()]);
      } catch (err) {
        if (!cancelled) console.warn('Suno: working offline, the server could not be reached.', err);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [refreshRecords, refreshUsage]);

  // Save this account's data (debounced) whenever it changes.
  useEffect(() => {
    if (!serverReady) return;
    const timer = window.setTimeout(() => {
      void api('/api/profile', {
        method: 'PUT',
        body: {
          name: userName,
          // The sign-up number decides which account incoming calls forwarded from that SIM reach.
          phone: isAuthenticated ? userPhone : '',
          city: userCity,
          memory: memoryChips,
          preferences,
          contacts,
          ask_before_address: askBeforeAddress,
          ask_before_cnic: askBeforeCnic,
          settings,
          lang,
          theme,
          onboarded: isAuthenticated,
        },
      }).catch(() => undefined);
    }, 700);
    return () => window.clearTimeout(timer);
  }, [
    serverReady,
    isAuthenticated,
    userName,
    userPhone,
    userCity,
    memoryChips,
    preferences,
    contacts,
    askBeforeAddress,
    askBeforeCnic,
    settings,
    lang,
    theme,
  ]);

  const signIn = useCallback((name: string, phone: string) => {
    const cleanName = name.trim() || 'Bilal Ahmed';
    const cleanPhone = phone.trim() || '+92 300 8249103';
    setUserName(cleanName);
    setUserPhone(cleanPhone);
    setIsAuthenticated(true);
    setMemoryChips((prev) =>
      prev.map((c) => (c.id === 'mem-name' ? { ...c, label: `Name: ${cleanName}`, value: cleanName } : c))
    );
    setHistoryStack([]);
    setScreen(shouldOfferInstall() ? 'install' : 'home');
  }, []);

  const updateIdentity = useCallback((name: string, city: string) => {
    setUserName(name);
    setUserCity(city);
    setMemoryChips((prev) =>
      prev.map((c) => (c.id === 'mem-name' ? { ...c, label: `Name: ${name}`, value: name } : c))
    );
  }, []);

  const dismissIncomingCall = useCallback(() => {
    setIncomingCall((prev) => ({ ...prev, active: false }));
  }, []);

  const triggerIncomingCall = useCallback((contact?: Contact) => {
    const target = contact ?? SEED_CONTACTS[0];
    setIncomingCall({
      active: true,
      contactName: target.name,
      contactNumber: target.phone,
      initials: target.initials,
      city: target.city,
      languages: target.languages,
      role: target.role,
    });
  }, []);

  const prefillDelegateFromContact = useCallback(
    (contact: Contact) => {
      setDelegateDraft((prev) => ({
        ...prev,
        recipient: `${contact.phone} · ${contact.name}`,
        contactName: contact.name,
        contactNumber: contact.phone,
        task:
          contact.defaultTask ||
          `Call ${contact.name} and ask for updates clearly. Confirm any fees or commitments before agreeing.`,
      }));
      navigate('delegate');
    },
    [navigate]
  );

  const speakTextAloud = useCallback(
    (text: string, isUrdu = false) => {
      if (!settings.speakAloudWithBrowserTts) return;
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = isUrdu ? 'ur-PK' : 'en-US';
        utterance.rate = 1.0;
        window.speechSynthesis.speak(utterance);
      } catch {
        // ignore TTS errors on restricted browsers
      }
    },
    [settings.speakAloudWithBrowserTts]
  );

  // --- Real calls (Twilio + the voice agent), driven by the backend's event stream -----------

  /** When a real call ends: fetch its verified record, add it to history and show the outcome. */
  const finishRealCall = useCallback(
    async (callId: string) => {
      if (finishedCallsRef.current.has(callId)) return;
      finishedCallsRef.current.add(callId);
      const timer = finishTimersRef.current.get(callId);
      if (timer) window.clearTimeout(timer);
      finishTimersRef.current.delete(callId);
      if (activeCallRef.current?.backendId === callId) {
        callStreamRef.current?.close();
        callStreamRef.current = null;
      }
      let record: CallRecord | null = null;
      try {
        record = await api<CallRecord>(`/api/calls/${callId}/record`);
        const saved = record;
        setCallHistory((prev) => [saved, ...prev.filter((r) => r.id !== saved.id)]);
        setSelectedOutcomeId(saved.id);
      } catch (err) {
        setAiError(err instanceof Error ? err.message : 'Could not load the call summary.');
      }
      void refreshUsage();
      setAiLoading(false);
      const showing = activeCallRef.current?.backendId === callId;
      if (showing) {
        setActiveCall(null);
        if (record && (screenRef.current === 'active-call' || screenRef.current === 'human-approval')) {
          setScreen('call-outcome');
        }
      }
    },
    [refreshUsage]
  );

  /** If the verifier's result doesn't arrive (e.g. nothing was said), wrap up anyway after a pause. */
  const scheduleFinish = useCallback(
    (callId: string, delayMs: number) => {
      if (finishedCallsRef.current.has(callId) || finishTimersRef.current.has(callId)) return;
      finishTimersRef.current.set(
        callId,
        window.setTimeout(() => void finishRealCall(callId), delayMs)
      );
    },
    [finishRealCall]
  );

  const handleCallEvent = useCallback(
    (callId: string, ev: CallEvent) => {
      setActiveCall((prev) => (prev && prev.backendId === callId ? applyCallEvent(prev, ev, langRef.current) : prev));
      if (ev.type === 'error') setAiError(String(ev.message ?? 'The voice agent hit a problem.'));
      if (ev.type === 'question') alertUser();
      if (ev.type === 'relay' && ev.urgent) alertUser();
      if (ev.type === 'verification' || ev.type === 'closed') void finishRealCall(callId);
      if (ev.type === 'outcome') scheduleFinish(callId, 3000);
      if (ev.type === 'status' && TERMINAL_STATUSES.has(String(ev.status))) scheduleFinish(callId, 5000);
    },
    [alertUser, finishRealCall, scheduleFinish]
  );

  const openCallStream = useCallback(
    async (callId: string) => {
      callStreamRef.current?.close();
      const source = new EventSource(await streamUrl(`/api/calls/${callId}/events`));
      source.onmessage = (message) => {
        try {
          handleCallEvent(callId, JSON.parse(message.data) as CallEvent);
        } catch {
          // ignore malformed events
        }
      };
      callStreamRef.current = source;
    },
    [handleCallEvent]
  );

  const newRealSession = (params: {
    contactName: string;
    contactNumber: string;
    mode: CallMode;
    language?: DelegateLanguage;
    taskPrompt?: string;
  }): ActiveCallSession => ({
    id: `active-${Date.now()}`,
    contactName: params.contactName || prettyNumber(params.contactNumber) || pick(langRef.current, 'Unknown caller', 'نامعلوم کالر'),
    contactNumber: params.contactNumber,
    mode: params.mode,
    language: params.language ?? 'Urdu + Eng',
    taskPrompt: params.taskPrompt || '',
    elapsedSeconds: 0,
    isPaused: false,
    isTakenOver: false,
    lastHeardQuote: pick(langRef.current, 'Calling… waiting for them to answer.', 'کال کی جا رہی ہے… ان کے جواب کا انتظار ہے۔'),
    transcript: [],
    activeCard: null,
    status: 'dialing',
  });

  const startRealCall = useCallback(
    async (params: { contactName: string; contactNumber: string; mode: CallMode; language?: DelegateLanguage; taskPrompt?: string }) => {
      const session = newRealSession(params);
      session.transcript = [
        { id: `sys-${Date.now()}`, speaker: 'decision', speakerLabel: pick(langRef.current, `Calling ${session.contactName}…`, `${session.contactName} کو کال کی جا رہی ہے…`), timestamp: '00:00', textEn: pick(langRef.current, 'Calling', 'کال کی جا رہی ہے') },
      ];
      setActiveCall(session);
      navigate('active-call');
      setAiLoading(true);
      setAiError(null);
      try {
        const selected = delegateDraft.selectedMemoryIds;
        const res = await api<{ id: string }>('/api/calls/start', {
          body: {
            to: params.contactNumber,
            contact_name: params.contactName,
            mode: params.mode,
            language: params.language,
            task: params.taskPrompt,
            // Personal context the user picked for this call (the name chip decides whether the agent says their name).
            context: memoryChips.filter((m) => selected.includes(m.id) && m.id !== 'mem-name').map((m) => m.value),
            share_name: selected.includes('mem-name'),
            preferences: preferences.map((p) => p.text),
            approval_above: delegateDraft.requireApprovalAbove2000 ? 2000 : null,
            ask_before_address: askBeforeAddress,
            voice: settings.voicePersona,
          },
        });
        setActiveCall((prev) => (prev && prev.id === session.id ? { ...prev, backendId: res.id } : prev));
        await openCallStream(res.id);
      } catch (err) {
        setAiError(err instanceof Error ? err.message : 'Could not place the call.');
        setActiveCall((prev) =>
          prev && prev.id === session.id
            ? {
                ...prev,
                status: 'failed',
                transcript: [
                  ...prev.transcript,
                  { id: `sys-failed-${Date.now()}`, speaker: 'decision', speakerLabel: pick(langRef.current, 'The call could not be placed', 'کال نہیں مل سکی'), timestamp: '00:00', textEn: pick(langRef.current, 'Failed', 'ناکام') },
                ],
              }
            : prev
        );
      } finally {
        setAiLoading(false);
      }
    },
    [askBeforeAddress, delegateDraft.requireApprovalAbove2000, delegateDraft.selectedMemoryIds, memoryChips, navigate, openCallStream, preferences, settings.voicePersona]
  );

  /** A real incoming call is already being answered by the agent; show it, optionally taking over. */
  const attachIncomingCall = useCallback(
    (callId: string, params: { contactName: string; contactNumber: string; mode: CallMode; taskPrompt?: string }) => {
      const session: ActiveCallSession = {
        ...newRealSession(params),
        backendId: callId,
        status: 'ringing',
        isTakenOver: params.mode === 'assisted',
        lastHeardQuote: pick(langRef.current, 'Call connected. Listening for live speech...', 'کال منسلک ہو گئی۔ براہِ راست گفتگو سنی جا رہی ہے...'),
      };
      setActiveCall(session);
      navigate('active-call');
      void openCallStream(callId);
      // Ends the ring: Suno answers with the user leading ("assisted") or the AI leading ("ai").
      api(`/api/calls/${callId}/pickup`, { body: { mode: params.mode === 'assisted' ? 'assisted' : 'ai' } }).catch(
        () => undefined
      );
      if (params.mode === 'assisted') {
        api(`/api/calls/${callId}/takeover`, { body: { on: true } }).catch((err) =>
          setAiError(err instanceof Error ? err.message : 'Could not take over the call.')
        );
      }
    },
    [navigate, openCallStream]
  );

  const declineIncomingCall = useCallback(() => {
    const pending = pendingIncomingRef.current;
    pendingIncomingRef.current = null;
    if (pending) {
      api(`/api/calls/${pending.callId}/hangup`, { method: 'POST' }).catch(() => undefined);
    }
    setIncomingCall((prev) => ({ ...prev, active: false }));
  }, []);

  /** Shows a real incoming call (from the events stream, or a tapped notification). */
  const presentIncomingCall = useCallback((callId: string, from: string, contactName: string, ring: boolean) => {
    const known = contactsRef.current.find((c) => numberKey(c.phone) && numberKey(c.phone) === numberKey(from));
    const name = known?.name || contactName || prettyNumber(from) || 'Unknown caller';
    pendingIncomingRef.current = { callId, number: prettyNumber(from) || from };
    setIncomingCall({
      active: true,
      contactName: name,
      contactNumber: prettyNumber(from) || from || 'Unknown number',
      initials: known?.initials || initialsOf(name),
      city: known?.city || (numberKey(from).startsWith('92') ? 'Pakistan' : 'Unknown location'),
      languages: known?.languages || 'Urdu & English',
      role: 'Ringing · choose how to answer',
    });
    if (ring) startRinging({ flash: settingsRef.current.cameraFlashAlert });
    if (!activeCallRef.current?.backendId) setScreen('incoming');
  }, []);

  // Ringing (vibration, flashlight, screen pulses) stops once the user leaves the incoming screen or the call ends.
  // The demo call (no real call behind it) rings too while its screen is open, so the alerts can be tried without a call.
  useEffect(() => {
    if (!incomingCall.active || screen !== 'incoming') stopRinging();
    else if (!pendingIncomingRef.current) startRinging({ flash: settingsRef.current.cameraFlashAlert });
  }, [incomingCall.active, screen]);
  useEffect(() => () => stopRinging(), []);

  // This account's app-wide events: real incoming calls to the Twilio number ring here.
  // The stream's address carries a sign-in token that expires after an hour, and the server closes
  // streams on every deploy and timeout. EventSource would reconnect with the old, expired token
  // and give up for good, so every reconnect builds a fresh address (fresh token) instead.
  useEffect(() => {
    if (!serverReady) return;
    let source: EventSource | null = null;
    let stopped = false;
    let retry: number | undefined;
    let delay = 1000;
    const onEvent = (message: MessageEvent) => {
      let ev: CallEvent;
      try {
        ev = JSON.parse(message.data) as CallEvent;
      } catch {
        return;
      }
      const callId = String(ev.call_id ?? '');
      if (ev.type === 'call_started' && ev.mode === 'incoming') {
        if (activeCallRef.current?.backendId === callId || finishedCallsRef.current.has(callId)) return;
        presentIncomingCall(callId, String(ev.from ?? ''), String(ev.contact_name || ''), true);
      }
      if (ev.type === 'call_status' && ev.status === 'connected' && pendingIncomingRef.current?.callId === callId) {
        stopRinging(); // the ring ended without a choice: Suno took a message, or the AI answered
      }
      if (ev.type === 'call_status' && TERMINAL_STATUSES.has(String(ev.status))) {
        if (pendingIncomingRef.current?.callId === callId) {
          // The caller hung up before the user opened the call; it's in history now.
          pendingIncomingRef.current = null;
          setIncomingCall((prev) => ({ ...prev, active: false }));
          if (screenRef.current === 'incoming') setScreen('home');
        }
        window.setTimeout(() => void refreshRecords(), 4000);
      }
    };
    const schedule = () => {
      if (stopped) return;
      window.clearTimeout(retry);
      retry = window.setTimeout(() => void connect(), delay);
      delay = Math.min(delay * 2, 30_000);
    };
    const connect = async () => {
      window.clearTimeout(retry);
      source?.close();
      source = null;
      let url: string;
      try {
        url = await streamUrl('/api/events');
      } catch {
        schedule();
        return;
      }
      if (stopped) return;
      const stream = new EventSource(url);
      source = stream;
      stream.onopen = () => {
        delay = 1000;
      };
      stream.onmessage = onEvent;
      stream.onerror = () => {
        stream.close();
        if (source === stream) schedule();
      };
    };
    // A phone that slept or a tab in the background may have lost the stream: reconnect when it's back.
    const onVisible = () => {
      if (document.visibilityState === 'visible' && (!source || source.readyState === EventSource.CLOSED)) void connect();
    };
    document.addEventListener('visibilitychange', onVisible);
    void connect();
    return () => {
      stopped = true;
      window.clearTimeout(retry);
      document.removeEventListener('visibilitychange', onVisible);
      source?.close();
    };
  }, [presentIncomingCall, refreshRecords, serverReady]);

  // --- Practice calls (Gemini plays the other person; nothing is dialled) -----------------

  const callTurnApi = useCallback(
    async (session: ActiveCallSession, userAction: string) => {
      setAiLoading(true);
      setAiError(null);
      try {
        const selectedMemoryValues = memoryChips
          .filter((m) => delegateDraft.selectedMemoryIds.includes(m.id))
          .map((m) => m.value);

        const data = await api<{
          speakerLabel?: string;
          callerMessageEn?: string;
          callerMessageUr?: string;
          aiSpokenReply?: string;
          needsInteraction?: boolean;
          interactionCard?: {
            variant?: DynamicInteractionCard['variant'];
            badgeText?: string;
            title?: string;
            description?: string;
            isUrduRtl?: boolean;
            options?: { label: string; meta?: string; summary: string }[];
            approvalDetails?: { subject: string; dateTime: string; location: string; amountLabel: string; amountValue: string };
          };
        }>('/api/call/turn', {
          body: {
            contactName: session.contactName,
            contactNumber: session.contactNumber,
            mode: session.mode,
            language: session.language,
            taskPrompt: session.taskPrompt,
            memoryContext: selectedMemoryValues,
            guardrails: {
              requireApprovalAbove2000: delegateDraft.requireApprovalAbove2000,
              discloseAiGreeting: delegateDraft.discloseAiGreeting,
              askBeforeAddress,
              askBeforeCnic,
            },
            transcript: session.transcript.map((item) => ({
              speaker: item.speakerLabel,
              text: item.textEn,
            })),
            userAction,
          },
        });

        if (data.needsInteraction && data.interactionCard) alertUser(); // the practice call needs the user too

        setActiveCall((prev) => {
          if (!prev || prev.id !== session.id) return prev;
          const timeStr = formatSeconds(prev.elapsedSeconds);
          const nextEntries = [...prev.transcript];

          if (data.callerMessageEn) {
            nextEntries.push({
              id: `caller-${Date.now()}`,
              speaker: 'caller',
              speakerLabel: `${data.speakerLabel || prev.contactName} · ${timeStr}`,
              timestamp: timeStr,
              textEn: data.callerMessageEn,
              textUr: data.callerMessageUr,
            });
          }

          if (data.aiSpokenReply && prev.mode === 'ai' && !prev.isTakenOver) {
            nextEntries.push({
              id: `ai-${Date.now() + 1}`,
              speaker: 'ai',
              speakerLabel: `${lang === 'ur' ? 'سُنو اے آئی (بلند آواز میں)' : 'Suno AI (Spoken aloud)'} · ${timeStr}`,
              timestamp: timeStr,
              textEn: `"${data.aiSpokenReply.replace(/^"|"$/g, '')}"`,
            });
          }

          let nextCard = prev.activeCard;
          if (data.needsInteraction && data.interactionCard) {
            const ic = data.interactionCard;
            const variant = ic.variant || 'choice';
            nextCard = {
              id: `card-${Date.now()}`,
              variant,
              badgeText: ic.badgeText || 'Action needed',
              badgeIcon:
                variant === 'memory_disclosure'
                  ? 'shield_person'
                  : variant === 'numeric_datetime'
                  ? 'edit_note'
                  : variant === 'approval'
                  ? 'verified_user'
                  : 'touch_app',
              title: ic.title || 'How should Suno respond?',
              description: ic.description,
              isUrduRtl: Boolean(ic.isUrduRtl),
              options: ic.options,
              checkboxOptions:
                variant === 'multi_choice_input' && Array.isArray(ic.options)
                  ? ic.options.map((o: { label: string }) => o.label)
                  : undefined,
              approvalDetails: ic.approvalDetails
                ? {
                    ...ic.approvalDetails,
                    lastHeard: data.callerMessageEn,
                  }
                : undefined,
            };
          }

          return {
            ...prev,
            isPaused: Boolean(data.needsInteraction && data.interactionCard),
            lastHeardQuote: data.callerMessageEn ? `"${data.callerMessageEn}"` : prev.lastHeardQuote,
            transcript: nextEntries,
            activeCard: nextCard,
          };
        });
      } catch (err) {
        setAiError(err instanceof Error ? err.message : 'Failed to connect with Suno AI.');
      } finally {
        setAiLoading(false);
      }
    },
    [
      askBeforeAddress,
      askBeforeCnic,
      delegateDraft.discloseAiGreeting,
      delegateDraft.requireApprovalAbove2000,
      delegateDraft.selectedMemoryIds,
      lang,
      memoryChips,
    ]
  );

  const loadScenarioPreset = useCallback(
    (presetKey: 'aga_khan' | 'daraz_courier' | 'kelectric_input' | 'memory_disclosure' | 'urdu_plumber') => {
      setAiError(null);
      if (presetKey === 'aga_khan') {
        setActiveCall(createInitialAgaKhanCall(lang));
      } else {
        setActiveCall(createScenarioCall(presetKey, lang));
      }
      setScreen('active-call');
      alertUser(); // each scenario opens on a card the user must answer: buzz and pulse like a real call
    },
    [alertUser, lang]
  );

  const startLiveCall = useCallback(
    (params: {
      contactName: string;
      contactNumber: string;
      mode: CallMode;
      language?: DelegateLanguage;
      taskPrompt?: string;
      presetKey?: 'aga_khan' | 'daraz_courier' | 'kelectric_input' | 'memory_disclosure' | 'urdu_plumber';
    }) => {
      setAiError(null);

      if (params.presetKey) {
        loadScenarioPreset(params.presetKey);
        return;
      }

      // Answering a real incoming call from the incoming-call screen.
      const pending = pendingIncomingRef.current;
      if (pending && numberKey(pending.number) === numberKey(params.contactNumber)) {
        pendingIncomingRef.current = null;
        attachIncomingCall(pending.callId, params);
        return;
      }

      // If starting default Aga Khan Hospital AI delegated call matching Stitch design
      if (
        params.mode === 'ai' &&
        (params.contactName.toLowerCase().includes('aga khan') || params.contactNumber.includes('111 911 911')) &&
        params.taskPrompt?.includes('Dr. Tariq')
      ) {
        const seeded = createInitialAgaKhanCall(lang);
        setActiveCall(seeded);
        navigate('active-call');
        return;
      }

      // A number the user typed: a real phone call through Twilio and the voice agent.
      if (!isPracticeNumber(params.contactNumber)) {
        void startRealCall(params);
        return;
      }

      const newSession: ActiveCallSession = {
        id: `active-${Date.now()}`,
        contactName: params.contactName || (lang === 'ur' ? 'نامعلوم کالر' : 'Unknown Caller'),
        contactNumber: params.contactNumber,
        mode: params.mode,
        language: params.language ?? 'Urdu + Eng',
        taskPrompt: params.taskPrompt || '',
        elapsedSeconds: 4,
        isPaused: false,
        isTakenOver: false,
        lastHeardQuote:
          lang === 'ur'
            ? 'کال منسلک ہو گئی۔ براہِ راست گفتگو سنی جا رہی ہے...'
            : 'Call connected. Listening for live speech...',
        transcript: [
          {
            id: `sys-${Date.now()}`,
            speaker: 'decision',
            speakerLabel:
              params.mode === 'ai'
                ? lang === 'ur'
                  ? 'سُنو اے آئی منسلک · اے آئی تعارف کروا دیا گیا'
                  : 'Suno AI connected · Disclosed assistant greeting'
                : lang === 'ur'
                ? 'اردو اور انگریزی براہِ راست کیپشنز فعال ہیں'
                : 'Live Urdu & English captions active',
            timestamp: '00:02',
            textEn: lang === 'ur' ? 'منسلک' : 'Connected',
          },
        ],
        activeCard: null,
      };

      setActiveCall(newSession);
      navigate('active-call');
      void callTurnApi(
        newSession,
        params.mode === 'ai'
          ? `Call just connected. Suno AI greets on behalf of ${userName} and states the task: "${params.taskPrompt}". Generate the remote person's first realistic response and whether Suno needs an interaction card.`
          : `Call just connected in Assisted mode with ${params.contactName}. Generate their opening greeting in English and Urdu.`
      );
    },
    [attachIncomingCall, callTurnApi, lang, loadScenarioPreset, navigate, startRealCall, userName]
  );

  const sendTypedReply = useCallback(
    async (rawText: string) => {
      const text = rawText.trim();
      const session = activeCallRef.current;
      if (!text || !session) return;

      if (session.backendId) {
        // Real call: the voice agent says it on the line; it comes back in the transcript stream.
        setAiLoading(true);
        try {
          await api(`/api/calls/${session.backendId}/reply`, { body: { text } });
        } catch (err) {
          setAiError(err instanceof Error ? err.message : 'Could not send your reply.');
        } finally {
          setAiLoading(false);
        }
        return;
      }

      speakTextAloud(text, /[؀-ۿ]/.test(text));
      const timeStr = formatSeconds(session.elapsedSeconds);

      const userEntry = {
        id: `user-${Date.now()}`,
        speaker: 'user' as const,
        speakerLabel: `${lang === 'ur' ? 'آپ (بلند آواز میں)' : 'You (Spoken aloud)'} · ${timeStr}`,
        timestamp: timeStr,
        textEn: text,
      };

      const updatedSession: ActiveCallSession = {
        ...session,
        transcript: [...session.transcript, userEntry],
      };
      setActiveCall(updatedSession);

      await callTurnApi(updatedSession, `The user typed a reply that was spoken aloud on the call: "${text}".`);
    },
    [callTurnApi, lang, speakTextAloud]
  );

  const requestNextCallerTurn = useCallback(
    async (actionNote?: string) => {
      const session = activeCallRef.current;
      if (!session) return;
      if (session.backendId) {
        // Real call: everything already arrives live; reconnect the stream in case it dropped.
        await openCallStream(session.backendId);
        return;
      }
      await callTurnApi(session, actionNote || 'Continue the conversation naturally.');
    },
    [callTurnApi, openCallStream]
  );

  const resolveInteractionCard = useCallback(
    async (summary: string, spokenInstruction?: string, answer?: CardAnswer) => {
      const session = activeCallRef.current;
      if (!session) return;
      const timeStr = formatSeconds(session.elapsedSeconds);

      const decisionEntry = {
        id: `dec-${Date.now()}`,
        speaker: 'decision' as const,
        speakerLabel: summary,
        timestamp: timeStr,
        textEn: summary,
      };

      const questionId = session.activeCard?.questionId;
      if (session.backendId && questionId) {
        // Real call: the answer goes to the agent that asked (through its ask_user tool).
        setActiveCall((prev) =>
          prev ? { ...prev, isPaused: false, activeCard: null, transcript: [...prev.transcript, decisionEntry] } : prev
        );
        setAiLoading(true);
        try {
          await api(`/api/calls/${session.backendId}/answer`, {
            body: { question_id: questionId, ...(answer ?? { answer: spokenInstruction || summary }) },
          });
        } catch (err) {
          setAiError(err instanceof Error ? err.message : 'Could not send your answer.');
        } finally {
          setAiLoading(false);
        }
        return;
      }

      if (spokenInstruction) {
        speakTextAloud(spokenInstruction, /[؀-ۿ]/.test(spokenInstruction));
      }

      const updatedSession: ActiveCallSession = {
        ...session,
        isPaused: false,
        activeCard: null,
        transcript: [...session.transcript, decisionEntry],
      };
      setActiveCall(updatedSession);

      await callTurnApi(
        updatedSession,
        `User resolved the AI interaction card with: "${summary}". ${
          spokenInstruction ? `Suno relayed: "${spokenInstruction}".` : ''
        } Generate the remote caller's confirmation or follow-up response.`
      );
    },
    [callTurnApi, speakTextAloud]
  );

  const toggleTakeover = useCallback(() => {
    const current = activeCallRef.current;
    if (current?.backendId) {
      // Real call: the agent switches to assisted relay (only says what you type), or takes the lead again.
      api(`/api/calls/${current.backendId}/takeover`, { body: { on: !current.isTakenOver } }).catch((err) =>
        setAiError(err instanceof Error ? err.message : 'Could not switch modes.')
      );
    }
    setActiveCall((prev) => {
      if (!prev) return prev;
      const nextTakenOver = !prev.isTakenOver;
      const timeStr = formatSeconds(prev.elapsedSeconds);
      return {
        ...prev,
        isTakenOver: nextTakenOver,
        mode: nextTakenOver ? 'assisted' : prev.backendId ? 'ai' : prev.mode,
        isPaused: false,
        transcript: [
          ...prev.transcript,
          {
            id: `takeover-${Date.now()}`,
            speaker: 'decision',
            speakerLabel: nextTakenOver
              ? lang === 'ur'
                ? 'آپ نے کال خود سنبھال لی (معاون کیپشنز)'
                : 'You took over the call (Assisted captions)'
              : lang === 'ur'
              ? 'کال دوبارہ سُنو اے آئی کے حوالے کر دی گئی'
              : 'Returned call to Suno AI',
            timestamp: timeStr,
            textEn: nextTakenOver
              ? lang === 'ur'
                ? 'دستی کنٹرول فعال ہے'
                : 'Manual takeover active'
              : lang === 'ur'
              ? 'اے آئی ایجنٹ دوبارہ فعال ہے'
              : 'AI agent resumed',
          },
        ],
      };
    });
  }, [lang]);

  const endActiveCall = useCallback(async () => {
    const session = activeCallRef.current;
    if (!session) {
      navigate('home');
      return;
    }

    if (session.backendId) {
      // Real call: hang up, then show the outcome once the verifier has re-read the transcript.
      const callId = session.backendId;
      setAiLoading(true);
      setAiError(null);
      if (!TERMINAL_STATUSES.has(session.status ?? '')) {
        await api(`/api/calls/${callId}/hangup`, { method: 'POST' }).catch(() => undefined);
      }
      scheduleFinish(callId, 12000);
      return;
    }
    if (session.status === 'failed') {
      // A real call that never got placed.
      setActiveCall(null);
      navigate('home');
      return;
    }

    const durationStr = formatSeconds(session.elapsedSeconds);
    const addedMinutes = Math.max(1, Math.round(session.elapsedSeconds / 60));

    setAiLoading(true);
    setAiError(null);

    let outcomeData: {
      badgeText: string;
      outcomeTitle: string;
      summary: string;
      commitments: { icon: string; text: string }[];
      followUpNote: string;
    } | null = null;

    try {
      outcomeData = await api('/api/call/outcome', {
        body: {
          contactName: session.contactName,
          duration: durationStr,
          mode: session.mode,
          transcript: session.transcript.map((tItem) => ({
            speaker: tItem.speakerLabel,
            text: tItem.textEn,
          })),
        },
      });
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to summarize outcome via AI.');
    } finally {
      setAiLoading(false);
    }

    const fallbackCommitments = session.transcript
      .filter((tr) => tr.speaker === 'decision')
      .map((tr) => ({ icon: 'check_circle', text: tr.speakerLabel }));

    const newRecord: CallRecord = {
      id: `call-${Date.now()}`,
      contactName: session.contactName,
      contactNumber: session.contactNumber,
      direction: 'outgoing',
      mode: session.mode,
      timestampLabel: lang === 'ur' ? 'ابھی' : 'Just now',
      duration: durationStr,
      badgeText: outcomeData?.badgeText || (session.mode === 'ai' ? (lang === 'ur' ? 'مکمل' : 'Completed') : (lang === 'ur' ? 'معاون' : 'Assisted')),
      badgeVariant: 'success',
      badgeIcon: session.mode === 'ai' ? 'check_circle' : 'closed_caption',
      shortSummary:
        outcomeData?.outcomeTitle ||
        fallbackCommitments[0]?.text ||
        `${session.contactName} (${durationStr})`,
      outcomeTitle:
        outcomeData?.outcomeTitle ||
        (lang === 'ur' ? `${session.contactName} کے ساتھ کال ختم ہوئی` : `Call ended with ${session.contactName}`),
      outcomeSummary:
        outcomeData?.summary ||
        (lang === 'ur'
          ? `${durationStr} دورانیے میں ${session.mode === 'ai' ? 'اے آئی کال' : 'معاون کیپشنز'} مکمل ہوئی۔`
          : `Call completed in ${session.mode === 'ai' ? 'AI delegated' : 'Assisted captions'} mode over ${durationStr}.`),
      commitments:
        outcomeData?.commitments && outcomeData.commitments.length > 0
          ? outcomeData.commitments
          : fallbackCommitments,
      followUpNote:
        outcomeData?.followUpNote ||
        (lang === 'ur'
          ? 'نیچے ٹرانسکرپٹ دیکھیں یا کسی بھی وقت سُنو کے ساتھ دوبارہ کال کریں۔'
          : 'Review transcript below or call back anytime with Suno.'),
      transcript: session.transcript.map((tr) => ({
        speakerLabel: tr.speakerLabel,
        tone: tr.speaker === 'ai' ? 'primary' : tr.speaker === 'user' || tr.speaker === 'decision' ? 'secondary' : 'surface',
        text: tr.textEn,
      })),
    };

    setCallHistory((prev) => [newRecord, ...prev]);
    setSelectedOutcomeId(newRecord.id);
    setSettings((prev) => ({
      ...prev,
      monthlyMinutesUsed: Math.min(prev.monthlyMinutesLimit, prev.monthlyMinutesUsed + addedMinutes),
    }));
    setActiveCall(null);
    setScreen('call-outcome');
  }, [lang, navigate, scheduleFinish]);

  const openCallOutcome = useCallback((callId: string) => {
    setSelectedOutcomeId(callId);
    navigate('call-outcome');
  }, [navigate]);

  /** A tapped notification opens its call: still ringing, in progress, or finished (its outcome). */
  const openCallFromNotification = useCallback(
    async (callId: string) => {
      stopRinging();
      try {
        const call = await api<{ mode?: string; status?: string; request?: Record<string, unknown> }>(
          `/api/calls/${encodeURIComponent(callId)}`
        );
        const request = call.request ?? {};
        if (activeCallRef.current?.backendId === callId) {
          setScreen('active-call');
        } else if (TERMINAL_STATUSES.has(String(call.status))) {
          await refreshRecords();
          openCallOutcome(callId);
        } else if (call.mode === 'incoming') {
          presentIncomingCall(callId, String(request.from ?? ''), String(request.contact_name ?? ''), false);
        } else {
          attachIncomingCall(callId, {
            contactName: String(request.contact_name || request.to || 'Call'),
            contactNumber: String(request.to ?? ''),
            mode: 'ai',
            taskPrompt: String(request.task ?? ''),
          });
        }
      } catch {
        // the call is gone, or belongs to another account
      }
    },
    [attachIncomingCall, openCallOutcome, presentIncomingCall, refreshRecords]
  );

  // The app opened from a notification (?call=<id>), or a notification tapped while the app is open.
  useEffect(() => {
    if (!serverReady) return;
    const callId = new URLSearchParams(window.location.search).get('call');
    if (!callId) return;
    window.history.replaceState(null, '', window.location.pathname);
    void openCallFromNotification(callId);
  }, [openCallFromNotification, serverReady]);

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type === 'suno-open-call' && event.data.callId) void openCallFromNotification(String(event.data.callId));
    };
    navigator.serviceWorker.addEventListener('message', onMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onMessage);
  }, [openCallFromNotification]);

  const markCalendarAdded = useCallback((callId: string) => {
    setCallHistory((prev) =>
      prev.map((c) => (c.id === callId ? { ...c, calendarAdded: true } : c))
    );
  }, []);

  const toggleMemoryChipDefault = useCallback((id: string) => {
    setMemoryChips((prev) =>
      prev.map((m) => (m.id === id ? { ...m, defaultIncluded: !m.defaultIncluded } : m))
    );
  }, []);

  const addMemoryChip = useCallback((label: string, value: string) => {
    const id = `mem-${Date.now()}`;
    setMemoryChips((prev) => [...prev, { id, label, value, defaultIncluded: true }]);
  }, []);

  const addPreference = useCallback((text: string) => {
    setPreferences((prev) => [...prev, { id: `pref-${Date.now()}`, text }]);
  }, []);

  const updatePreference = useCallback((id: string, text: string) => {
    setPreferences((prev) => prev.map((p) => (p.id === id ? { ...p, text } : p)));
  }, []);

  const deletePreference = useCallback((id: string) => {
    setPreferences((prev) => prev.filter((p) => p.id !== id));
  }, []);

  const updateSettings = useCallback((patch: Partial<SunoSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const resetAllData = useCallback(() => {
    // Deletes this account's calls, transcripts and profile on the server too.
    api('/api/data', { method: 'DELETE' }).catch((err) =>
      setAiError(err instanceof Error ? err.message : 'Could not delete your data on the server.')
    );
    callStreamRef.current?.close();
    callStreamRef.current = null;
    localStorage.removeItem(STORAGE_KEY);
    setIsAuthenticated(false);
    setUserName('Bilal Ahmed');
    setUserPhone('+92 300 8249103');
    setUserCity('Karachi (Clifton Block 4)');
    setLangState('en');
    setThemeState('light');
    setContacts(SEED_CONTACTS);
    setCallHistory(SEED_CALL_HISTORY);
    setMemoryChips(SEED_MEMORY_CHIPS);
    setPreferences(SEED_PREFERENCES);
    setAskBeforeAddress(true);
    setAskBeforeCnic(true);
    setSettings(SEED_SETTINGS);
    setActiveCall(createInitialAgaKhanCall('en'));
    setScreen('onboarding');
  }, []);

  const t = TRANSLATIONS[lang];

  return (
    <SunoContext.Provider
      value={{
        screen,
        navigate,
        goBack,
        t,
        lang,
        setLang,
        theme,
        setTheme,
        isAuthenticated,
        signIn,
        userName,
        userPhone,
        userCity,
        updateIdentity,
        contacts,
        incomingCall,
        dismissIncomingCall,
        declineIncomingCall,
        triggerIncomingCall,
        dialNumber,
        setDialNumber,
        dialMode,
        setDialMode,
        delegateDraft,
        setDelegateDraft,
        prefillDelegateFromContact,
        activeCall,
        aiLoading,
        aiError,
        clearAiError: () => setAiError(null),
        startLiveCall,
        loadScenarioPreset,
        sendTypedReply,
        requestNextCallerTurn,
        resolveInteractionCard,
        enableAlerts,
        testAlerts,
        toggleTakeover,
        endActiveCall,
        speakTextAloud,
        callHistory,
        selectedOutcomeId,
        openCallOutcome,
        markCalendarAdded,
        memoryChips,
        toggleMemoryChipDefault,
        addMemoryChip,
        preferences,
        addPreference,
        updatePreference,
        deletePreference,
        askBeforeAddress,
        setAskBeforeAddress,
        askBeforeCnic,
        setAskBeforeCnic,
        settings,
        updateSettings,
        resetAllData,
        pwa,
      }}
    >
      {children}
    </SunoContext.Provider>
  );
}

export function useSuno() {
  const ctx = useContext(SunoContext);
  if (!ctx) throw new Error('useSuno must be used inside SunoProvider');
  return ctx;
}
