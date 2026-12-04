import { LanguageCode } from '../types/suno';

export interface Translations {
  appName: string;
  navHome: string;
  navDialer: string;
  navHistory: string;
  navMemory: string;
  navSettings: string;
  onboardingBadge: string;
  onboardingTitle: string;
  onboardingSubtitle: string;
  capCaptionsTitle: string;
  capCaptionsDesc: string;
  capDelegationTitle: string;
  capDelegationDesc: string;
  createAccountTitle: string;
  fullNameLabel: string;
  mobileNumberLabel: string;
  mobileNumberHint: string;
  sendSmsBtn: string;
  alreadyHaveAccountBtn: string;
  onboardingFooter: string;
  incomingBannerTitle: string;
  incomingRinging: string;
  openBtn: string;
  makeACall: string;
  makeACallSub: string;
  delegateACall: string;
  delegateACallSub: string;
  quickContacts: string;
  manage: string;
  recentCalls: string;
  seeAll: string;
  callHistoryTitle: string;
  personalMemoryTitle: string;
  personalMemorySub: string;
  settingsTitle: string;
  backLabel: string;
}

export const TRANSLATIONS: Record<LanguageCode, Translations> = {
  en: {
    appName: 'Suno',
    navHome: 'Home',
    navDialer: 'Dialer',
    navHistory: 'History',
    navMemory: 'Memory',
    navSettings: 'Settings',
    onboardingBadge: 'Works with any regular phone',
    onboardingTitle: 'Every phone call, clearly yours.',
    onboardingSubtitle:
      'Read live Urdu & English captions, type replies spoken aloud, or ask Suno AI to handle calls for you. The other person needs no app.',
    capCaptionsTitle: 'Live speaker captions',
    capCaptionsDesc: 'Real-time Urdu & English text',
    capDelegationTitle: 'AI call delegation',
    capDelegationDesc: 'Pauses for your approval before committing',
    createAccountTitle: 'Create your Suno account',
    fullNameLabel: 'Full name',
    mobileNumberLabel: 'Pakistani mobile number',
    mobileNumberHint: 'We verify via SMS code — no voice call needed',
    sendSmsBtn: 'Send SMS verification code',
    alreadyHaveAccountBtn: 'I already have an account',
    onboardingFooter: 'WCAG AA Accessible · Visual & Haptic Alerts Enabled',
    incomingBannerTitle: 'Incoming call · Visual alert',
    incomingRinging: 'Ringing',
    openBtn: 'Open',
    makeACall: 'Make a call',
    makeACallSub: 'Live captions',
    delegateACall: 'Delegate a call',
    delegateACallSub: 'AI handles it',
    quickContacts: 'Quick contacts',
    manage: 'Manage',
    recentCalls: 'Recent calls',
    seeAll: 'See all',
    callHistoryTitle: 'Call history',
    personalMemoryTitle: 'Personal memory',
    personalMemorySub: 'Control what Suno knows and shares',
    settingsTitle: 'Settings',
    backLabel: 'Back',
  },
  ur: {
    appName: 'سُنو',
    navHome: 'ہوم',
    navDialer: 'ڈائلر',
    navHistory: 'تاریخ',
    navMemory: 'یادداشت',
    navSettings: 'ترتیبات',
    onboardingBadge: 'کسی بھی عام فون پر کام کرتا ہے',
    onboardingTitle: 'ہر فون کال، اب صاف اور آسان۔',
    onboardingSubtitle:
      'اردو اور انگریزی میں براہِ راست کیپشن پڑھیں، جواب ٹائپ کریں، یا سُنو اے آئی کو کال سونپ دیں۔ دوسرے شخص کو کسی ایپ کی ضرورت نہیں۔',
    capCaptionsTitle: 'براہِ راست کیپشنز',
    capCaptionsDesc: 'فوری اردو اور انگریزی تحریر',
    capDelegationTitle: 'اے آئی کال ذمہ داری',
    capDelegationDesc: 'فیصلے سے پہلے آپ کی منظوری لیتا ہے',
    createAccountTitle: 'اپنا سُنو اکاؤنٹ بنائیں',
    fullNameLabel: 'پورا نام',
    mobileNumberLabel: 'پاکستانی موبائل نمبر',
    mobileNumberHint: 'ایس ایم ایس کوڈ کے ذریعے تصدیق — وائس کال کی ضرورت نہیں',
    sendSmsBtn: 'تصدیقی ایس ایم ایس کوڈ بھیجیں',
    alreadyHaveAccountBtn: 'میرا پہلے سے اکاؤنٹ ہے',
    onboardingFooter: 'قابلِ رسائی ڈیزائن · بصری اور وائبریشن الرٹس فعال ہیں',
    incomingBannerTitle: 'آنے والی کال · بصری الرٹ',
    incomingRinging: 'گھنٹی بج رہی ہے',
    openBtn: 'کھولیں',
    makeACall: 'کال کریں',
    makeACallSub: 'براہِ راست کیپشنز',
    delegateACall: 'کال سونپیں',
    delegateACallSub: 'اے آئی بات کرے گا',
    quickContacts: 'فوری رابطے',
    manage: 'ترتیب دیں',
    recentCalls: 'حالیہ کالز',
    seeAll: 'سب دیکھیں',
    callHistoryTitle: 'کال ہسٹری',
    personalMemoryTitle: 'ذاتی یادداشت',
    personalMemorySub: 'کنٹرول کریں کہ سُنو کیا جانتا اور شیئر کرتا ہے',
    settingsTitle: 'ترتیبات',
    backLabel: 'واپس',
  },
};
