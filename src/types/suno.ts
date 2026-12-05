export type ScreenId =
  | 'onboarding'
  | 'home'
  | 'dialer'
  | 'delegate'
  | 'incoming'
  | 'active-call'
  | 'human-approval'
  | 'call-outcome'
  | 'call-history'
  | 'memory'
  | 'settings'
  | 'install';

export type LanguageCode = 'en' | 'ur';
export type CallMode = 'assisted' | 'ai';
export type DelegateLanguage = 'Urdu + Eng' | 'Urdu only' | 'English';

export interface Contact {
  id: string;
  name: string;
  initials: string;
  phone: string;
  city: string;
  languages: string;
  role: string;
  avatarTone: 'primary' | 'secondary' | 'tertiary';
  defaultMode: CallMode;
  defaultTask?: string;
}

export type InteractionCardVariant =
  | 'choice'
  | 'multi_choice_input'
  | 'numeric_datetime'
  | 'memory_disclosure'
  | 'approval';

export interface InteractionOption {
  label: string;
  meta?: string;
  summary: string;
  /** What the agent receives when this option is chosen (generated cards). */
  answer?: string;
}

/** The structured answer a card sends back to the agent on a real call. */
export interface CardAnswer {
  answer?: string;
  values?: Record<string, string>;
  declined?: boolean;
}

export interface ApprovalDetails {
  subject: string;
  dateTime: string;
  location: string;
  amountLabel: string;
  amountValue: string;
  lastHeard?: string;
}

export interface DynamicInteractionCard {
  id: string;
  variant: InteractionCardVariant;
  badgeText: string;
  badgeIcon: string;
  title: string;
  description?: string;
  isUrduRtl?: boolean;
  options?: InteractionOption[];
  checkboxOptions?: string[];
  customPlaceholder?: string;
  numericLabel?: string;
  numericDefault?: string;
  dateDefault?: string;
  timeDefault?: string;
  memoryHighlight?: string;
  primaryActionLabel?: string;
  secondaryActionLabel?: string;
  tertiaryActionLabel?: string;
  approvalDetails?: ApprovalDetails;
  // Cards the voice agent generates during a real call (via its ask_user tool):
  questionId?: string;
  kind?: 'question' | 'approval';
  primaryAnswer?: string;
  secondaryAnswer?: string;
  tertiaryAnswer?: string;
  secondaryDeclines?: boolean;
  tertiaryDeclines?: boolean;
  summaryPrefix?: string;
  textFieldId?: string;
  showNumeric?: boolean;
  showDate?: boolean;
  showTime?: boolean;
  numericInputType?: 'number' | 'text';
  dateLabel?: string;
  timeLabel?: string;
  fieldIds?: { numeric?: string; date?: string; time?: string };
}

export interface TranscriptEntry {
  id: string;
  speaker: 'caller' | 'ai' | 'user' | 'decision';
  speakerLabel: string;
  timestamp: string;
  textEn: string;
  textUr?: string;
  /** The language the line was spoken in (real calls); the caption leads in that language. */
  spokenLang?: 'ur' | 'en';
  /** The line as spoken, in Roman letters (Urdu in Roman Urdu). */
  textRoman?: string;
  /** When a real-call line finished (ms since epoch); Roman mode waits a little for its caption. */
  finalAt?: number;
}

export interface ActiveCallSession {
  id: string;
  contactName: string;
  contactNumber: string;
  mode: CallMode;
  language: DelegateLanguage;
  taskPrompt: string;
  elapsedSeconds: number;
  isPaused: boolean;
  isTakenOver: boolean;
  transcript: TranscriptEntry[];
  activeCard: DynamicInteractionCard | null;
  lastHeardQuote: string;
  /** Set for real phone calls: the backend call id (practice calls don't have one). */
  backendId?: string;
  status?: string;
}

export interface CallCommitment {
  icon: string;
  text: string;
}

export interface CallRecord {
  id: string;
  contactName: string;
  contactNumber: string;
  direction: 'outgoing' | 'incoming' | 'missed';
  mode: CallMode | 'missed';
  timestampLabel: string;
  duration: string;
  badgeText: string;
  badgeVariant: 'success' | 'secondary' | 'warning' | 'error' | 'neutral';
  badgeIcon: string;
  shortSummary: string;
  outcomeTitle: string;
  outcomeSummary: string;
  commitments: CallCommitment[];
  followUpNote: string;
  transcript: Array<{
    speakerLabel: string;
    tone: 'primary' | 'surface' | 'secondary';
    text: string;
    textRoman?: string;
  }>;
  calendarAdded?: boolean;
  /** A real call from the backend (not seeded demo history). */
  real?: boolean;
  hasBooking?: boolean;
}

export interface MemoryContextChip {
  id: string;
  label: string;
  value: string;
  defaultIncluded: boolean;
}

export interface CallingPreference {
  id: string;
  text: string;
}

export interface SunoSettings {
  voicePersona: string;
  speakingPace: string;
  cameraFlashAlert: boolean;
  strongVibrationPause: boolean;
  saveTranscripts30Days: boolean;
  monthlyMinutesUsed: number;
  monthlyMinutesLimit: number;
  speakAloudWithBrowserTts: boolean;
  /** Live captions: Roman Urdu (default), or Urdu script with English. */
  captionScript?: 'roman' | 'both';
}
