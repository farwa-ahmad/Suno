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
import {
  ActiveCallSession,
  CallMode,
  CallRecord,
  CallingPreference,
  Contact,
  DelegateLanguage,
  LanguageCode,
  MemoryContextChip,
  ScreenId,
  SunoSettings,
} from '../types/suno';

export function formatSeconds(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60)
    .toString()
    .padStart(2, '0');
  const secs = (totalSeconds % 60).toString().padStart(2, '0');
  return `${mins}:${secs}`;
}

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
  resolveInteractionCard: (summary: string, spokenInstruction?: string) => Promise<void>;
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
}

const SunoContext = createContext<SunoContextValue | null>(null);

export function SunoProvider({ children }: { children: React.ReactNode }) {
  const initial = useMemo(() => loadInitialState(), []);

  const [screen, setScreen] = useState<ScreenId>(initial.isAuthenticated ? 'home' : 'onboarding');
  const [historyStack, setHistoryStack] = useState<ScreenId[]>([]);

  const [isAuthenticated, setIsAuthenticated] = useState(initial.isAuthenticated);
  const [userName, setUserName] = useState(initial.userName);
  const [userPhone, setUserPhone] = useState(initial.userPhone);
  const [userCity, setUserCity] = useState(initial.userCity);
  const [lang, setLangState] = useState<LanguageCode>(initial.lang);
  const [theme, setThemeState] = useState<'light' | 'dark'>(initial.theme);

  const [contacts] = useState<Contact[]>(initial.contacts);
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

  const activeCallRef = useRef(activeCall);
  activeCallRef.current = activeCall;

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

  // Persist user data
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

  const signIn = useCallback((name: string, phone: string) => {
    const cleanName = name.trim() || 'Bilal Ahmed';
    const cleanPhone = phone.trim() || '+92 300 8249103';
    setUserName(cleanName);
    setUserPhone(cleanPhone);
    setIsAuthenticated(true);
    setMemoryChips((prev) =>
      prev.map((c) => (c.id === 'mem-name' ? { ...c, label: `Name: ${cleanName}`, value: cleanName } : c))
    );
    setScreen('home');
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
        utterance.rate = settings.speakingPace.includes('0.85')
          ? 0.85
          : settings.speakingPace.includes('1.15')
          ? 1.15
          : 1.0;
        window.speechSynthesis.speak(utterance);
      } catch {
        // ignore TTS errors on restricted browsers
      }
    },
    [settings.speakAloudWithBrowserTts, settings.speakingPace]
  );

  const callTurnApi = useCallback(
    async (session: ActiveCallSession, userAction: string) => {
      setAiLoading(true);
      setAiError(null);
      try {
        const selectedMemoryValues = memoryChips
          .filter((m) => delegateDraft.selectedMemoryIds.includes(m.id))
          .map((m) => m.value);

        const res = await fetch('/api/call/turn', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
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
          }),
        });

        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.error || 'Unable to reach Suno AI call service.');
        }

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
    },
    [lang]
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
    [callTurnApi, lang, loadScenarioPreset, navigate, userName]
  );

  const sendTypedReply = useCallback(
    async (rawText: string) => {
      const text = rawText.trim();
      const session = activeCallRef.current;
      if (!text || !session) return;

      speakTextAloud(text, /[\u0600-\u06FF]/.test(text));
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
      await callTurnApi(session, actionNote || 'Continue the conversation naturally.');
    },
    [callTurnApi]
  );

  const resolveInteractionCard = useCallback(
    async (summary: string, spokenInstruction?: string) => {
      const session = activeCallRef.current;
      if (!session) return;
      const timeStr = formatSeconds(session.elapsedSeconds);

      if (spokenInstruction) {
        speakTextAloud(spokenInstruction, /[\u0600-\u06FF]/.test(spokenInstruction));
      }

      const decisionEntry = {
        id: `dec-${Date.now()}`,
        speaker: 'decision' as const,
        speakerLabel: summary,
        timestamp: timeStr,
        textEn: summary,
      };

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
    setActiveCall((prev) => {
      if (!prev) return prev;
      const nextTakenOver = !prev.isTakenOver;
      const timeStr = formatSeconds(prev.elapsedSeconds);
      return {
        ...prev,
        isTakenOver: nextTakenOver,
        mode: nextTakenOver ? 'assisted' : prev.mode,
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
      const res = await fetch('/api/call/outcome', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contactName: session.contactName,
          duration: durationStr,
          mode: session.mode,
          transcript: session.transcript.map((tItem) => ({
            speaker: tItem.speakerLabel,
            text: tItem.textEn,
          })),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json?.error || 'Could not generate AI call outcome.');
      }
      outcomeData = json;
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
  }, [lang, navigate]);

  const openCallOutcome = useCallback((callId: string) => {
    setSelectedOutcomeId(callId);
    navigate('call-outcome');
  }, [navigate]);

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
    localStorage.removeItem(STORAGE_KEY);
    setIsAuthenticated(false);
    setUserName('Bilal Ahmed');
    setUserPhone('+92 300 8249103');
    setUserCity('Karachi (Clifton Block 4)');
    setLangState('en');
    setThemeState('light');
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
