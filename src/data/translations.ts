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
  settingsAppearance: string;
  settingsDarkMode: string;
  settingsLightMode: string;
  settingsLanguageDir: string;
  settingsVoiceHeading: string;
  settingsVoicePersona: string;
  settingsSpeakingPace: string;
  settingsSpeakTypedReplies: string;
  settingsVisualAlertsHeading: string;
  settingsCameraFlash: string;
  settingsStrongVibration: string;
  settingsPrivacyHeading: string;
  settingsMonthlyMinutes: string;
  settingsMinutesUnit: string;
  settingsSaveTranscripts: string;
  settingsDeleteHeading: string;
  settingsDeleteDesc: string;
  settingsDeleteBtn: string;
  settingsConfirmDeleteBtn: string;
  settingsCancelBtn: string;
  simulateIncomingCall: string;
  alertsReadyTitle: string;
  alertsReadySub: string;
  testAlertBtn: string;
  liveScenariosTitle: string;
  liveScenariosSub: string;
  scenarioAgaKhan: string;
  scenarioDaraz: string;
  scenarioKelectric: string;
  scenarioUrduPlumber: string;
  scenarioMemoryCheck: string;
  statusConfirmed: string;
  noActiveCallTitle: string;
  noActiveCallSub: string;
  openDialerBtn: string;
  resumeDemoCallBtn: string;
  minimizeToHomeLabel: string;
  hdCaptionsBadge: string;
  agentWaitingTitle: string;
  agentWaitingSub: string;
  fullViewBtn: string;
  cardsBarLabel: string;
  retryBtn: string;
  transcribingLabel: string;
  quickReplySlowly: string;
  quickReplySms: string;
  quickReplyThanks: string;
  nextCallerTurnBtn: string;
  typeReplyPlaceholder: string;
  speakReplyLabel: string;
  takeOverCallBtn: string;
  resumeAiBtn: string;
  endCallBtn: string;
  storedInMemoryLabel: string;
  preferredDateLabel: string;
  timeLabel: string;
  callPausedPrefix: string;
  lastHeardLabel: string;
  approvalRequiredBadge: string;
  confirmCommitmentTitle: string;
  subjectLabel: string;
  dateTimeLabel: string;
  locationLabel: string;
  suggestAlternativeLabel: string;
  suggestAlternativePlaceholder: string;
  approveConfirmPrefix: string;
  sendAlternativeBtn: string;
  rejectOfferBtn: string;
  backToCallHistoryLabel: string;
  callOutcomeTitle: string;
  noOutcomeSelected: string;
  goToCallHistoryBtn: string;
  goalCompletedBadge: string;
  confirmedCommitmentsTitle: string;
  followUpTitle: string;
  addToCalendarBtn: string;
  addedToCalendarBtn: string;
  callBackBtn: string;
  fullTranscriptTitle: string;
  noTranscriptRecorded: string;
  dismissBtn: string;
  incomingRingingHeader: string;
  hapticFlashBadge: string;
  incomingDesc: string;
  answerWithSunoBtn: string;
  letAiHandleBtn: string;
  declineCallBtn: string;
  homeInstallTitle: string;
  homeInstallSub: string;
  settingsInstallTitle: string;
  settingsInstallSub: string;
  installReadyBadge: string;
  installAlreadyInstalledBadge: string;
  installTitle: string;
  installSubtitle: string;
  installAndroidTab: string;
  installIosTab: string;
  installAndroidHeading: string;
  installAndroidStep1Title: string;
  installAndroidStep1Desc: string;
  installAndroidStep2Title: string;
  installAndroidStep2Desc: string;
  installIosHeading: string;
  installIosStep1Title: string;
  installIosStep1Desc: string;
  installIosStep2Title: string;
  installIosStep2Desc: string;
  installCarrierNote: string;
  installCtaBtn: string;
  installOpenAppBtn: string;
  installContinueBrowserBtn: string;
  installManualHintAndroid: string;
  installManualHintIos: string;
  installSuccessMsg: string;
  offlineBanner: string;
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
    settingsAppearance: 'Appearance',
    settingsDarkMode: 'Dark mode',
    settingsLightMode: 'Light mode',
    settingsLanguageDir: 'Language & layout direction',
    settingsVoiceHeading: 'Spoken voice preferences',
    settingsVoicePersona: 'AI voice persona',
    settingsSpeakingPace: 'Speaking pace',
    settingsSpeakTypedReplies: 'Speak typed replies via device audio',
    settingsVisualAlertsHeading: 'Visual & haptic alerts',
    settingsCameraFlash: 'Camera flash on incoming call',
    settingsStrongVibration: 'Strong vibration for AI pauses',
    settingsPrivacyHeading: 'Privacy & usage limits',
    settingsMonthlyMinutes: 'Monthly AI call minutes',
    settingsMinutesUnit: 'min',
    settingsSaveTranscripts: 'Save call transcripts for 30 days',
    settingsDeleteHeading: 'Data & account deletion',
    settingsDeleteDesc: 'Permanently erase all call transcripts and personal memory.',
    settingsDeleteBtn: 'Delete all my data',
    settingsConfirmDeleteBtn: 'Confirm permanent erase',
    settingsCancelBtn: 'Cancel',
    simulateIncomingCall: 'Simulate incoming call',
    alertsReadyTitle: 'Visual & haptic alerts ready',
    alertsReadySub: 'Incoming calls flash & vibrate automatically',
    testAlertBtn: 'Test alert',
    liveScenariosTitle: 'Live call scenarios',
    liveScenariosSub: 'Interactive AI cards',
    scenarioAgaKhan: 'Aga Khan Slot',
    scenarioDaraz: 'Daraz Courier',
    scenarioKelectric: 'K-Electric 118',
    scenarioUrduPlumber: 'اردو پلمبر کال',
    scenarioMemoryCheck: 'Memory Check',
    statusConfirmed: 'Confirmed',
    noActiveCallTitle: 'No active call',
    noActiveCallSub: 'Start a live captioned call from the Dialer or delegate a call to Suno AI.',
    openDialerBtn: 'Open Dialer',
    resumeDemoCallBtn: 'Resume Demo Call',
    minimizeToHomeLabel: 'Minimize to Home',
    hdCaptionsBadge: 'HD Captions',
    agentWaitingTitle: 'Agent waiting for your reply',
    agentWaitingSub: 'Suno asked the other person to hold briefly',
    fullViewBtn: 'Full view',
    cardsBarLabel: 'Cards:',
    retryBtn: 'Retry',
    transcribingLabel: 'Transcribing & translating live speech...',
    quickReplySlowly: 'Please speak slowly',
    quickReplySms: 'Send SMS details',
    quickReplyThanks: 'Thank you',
    nextCallerTurnBtn: 'Next caller turn',
    typeReplyPlaceholder: 'Type reply to speak aloud...',
    speakReplyLabel: 'Speak reply aloud',
    takeOverCallBtn: 'Take over call',
    resumeAiBtn: 'Resume AI',
    endCallBtn: 'End call',
    storedInMemoryLabel: 'Stored in memory:',
    preferredDateLabel: 'Preferred date',
    timeLabel: 'Time',
    callPausedPrefix: 'Call paused',
    lastHeardLabel: 'Last heard from caller',
    approvalRequiredBadge: 'Approval required before Suno commits',
    confirmCommitmentTitle: 'Confirm commitment & fee',
    subjectLabel: 'Subject',
    dateTimeLabel: 'Date & time',
    locationLabel: 'Location',
    suggestAlternativeLabel: 'Or suggest an alternative to Suno',
    suggestAlternativePlaceholder: 'e.g. Ask for 4:45 PM or Friday morning',
    approveConfirmPrefix: 'Approve & confirm',
    sendAlternativeBtn: 'Send alternative',
    rejectOfferBtn: 'Reject offer',
    backToCallHistoryLabel: 'Back to Call History',
    callOutcomeTitle: 'Call outcome',
    noOutcomeSelected: 'No call outcome selected.',
    goToCallHistoryBtn: 'Go to Call History',
    goalCompletedBadge: 'Goal completed',
    confirmedCommitmentsTitle: 'Confirmed commitments',
    followUpTitle: 'Follow-up & unresolved',
    addToCalendarBtn: 'Add to calendar',
    addedToCalendarBtn: 'Added to calendar',
    callBackBtn: 'Call back',
    fullTranscriptTitle: 'Full call transcript',
    noTranscriptRecorded: 'No spoken transcript was recorded for this call.',
    dismissBtn: 'Dismiss',
    incomingRingingHeader: 'Incoming call · Ringing',
    hapticFlashBadge: 'Haptic + Flash',
    incomingDesc:
      'Caller hears a regular ring. Suno starts live captions the moment you answer, or speaks for you if you let AI handle it.',
    answerWithSunoBtn: 'Answer with Suno',
    letAiHandleBtn: 'Let AI handle it',
    declineCallBtn: 'Decline call',
    homeInstallTitle: 'Install Suno on your phone',
    homeInstallSub: 'Get instant visual incoming-call alerts',
    settingsInstallTitle: 'Install Suno on phone',
    settingsInstallSub: 'Android & iPhone home-screen setup',
    installReadyBadge: 'Ready to install · 4.2 MB',
    installAlreadyInstalledBadge: 'Installed on your device',
    installTitle: 'Install Suno on your phone',
    installSubtitle:
      'Add Suno to your home screen for instant calling, visual incoming-call alerts, and live Urdu & English captions without opening a browser.',
    installAndroidTab: 'Android',
    installIosTab: 'iPhone (iOS)',
    installAndroidHeading: '2-step Android setup',
    installAndroidStep1Title: 'Tap "Install Suno app" below',
    installAndroidStep1Desc: 'Adds Suno directly to your home screen and app drawer.',
    installAndroidStep2Title: 'Allow visual & call-screen alerts',
    installAndroidStep2Desc: 'So incoming calls flash your screen and vibrate even on silent.',
    installIosHeading: 'Add to iPhone Home Screen',
    installIosStep1Title: 'Tap the Safari Share button',
    installIosStep1Desc: 'At the bottom of your Safari screen.',
    installIosStep2Title: 'Choose "Add to Home Screen"',
    installIosStep2Desc: 'Launch Suno full-screen anytime with one tap.',
    installCarrierNote:
      'Works with Jazz, Zong, Telenor, Ufone & PTCL numbers. Callers need nothing installed.',
    installCtaBtn: 'Install Suno app',
    installOpenAppBtn: 'Suno is installed · Go to Home',
    installContinueBrowserBtn: 'Continue in browser',
    installManualHintAndroid:
      'Open your browser menu (⋮) and choose "Install app" or "Add to Home screen" to finish installing Suno.',
    installManualHintIos:
      'In Safari, tap the Share button at the bottom of your screen, then choose "Add to Home Screen".',
    installSuccessMsg: 'Suno was added to your home screen.',
    offlineBanner: 'Offline mode · Saved transcripts & memory available',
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
    settingsAppearance: 'ظاہری شکل',
    settingsDarkMode: 'ڈارک موڈ',
    settingsLightMode: 'لائٹ موڈ',
    settingsLanguageDir: 'زبان اور لے آؤٹ کی سمت',
    settingsVoiceHeading: 'بولنے کی آواز کی ترتیبات',
    settingsVoicePersona: 'اے آئی آواز کا انداز',
    settingsSpeakingPace: 'بولنے کی رفتار',
    settingsSpeakTypedReplies: 'ٹائپ کیے گئے جوابات ڈیوائس آڈیو پر بولیں',
    settingsVisualAlertsHeading: 'بصری اور وائبریشن الرٹس',
    settingsCameraFlash: 'آنے والی کال پر کیمرہ فلیش',
    settingsStrongVibration: 'اے آئی کے وقفے پر تیز وائبریشن',
    settingsPrivacyHeading: 'رازداری اور استعمال کی حد',
    settingsMonthlyMinutes: 'ماہانہ اے آئی کال منٹ',
    settingsMinutesUnit: 'منٹ',
    settingsSaveTranscripts: 'کال ٹرانسکرپٹس 30 دن تک محفوظ رکھیں',
    settingsDeleteHeading: 'ڈیٹا اور اکاؤنٹ حذف کریں',
    settingsDeleteDesc: 'تمام کال ٹرانسکرپٹس اور ذاتی یادداشت مستقل طور پر مٹا دیں۔',
    settingsDeleteBtn: 'میرا تمام ڈیٹا حذف کریں',
    settingsConfirmDeleteBtn: 'مستقل طور پر مٹانے کی تصدیق کریں',
    settingsCancelBtn: 'منسوخ کریں',
    simulateIncomingCall: 'آنے والی کال کا تجربہ کریں',
    alertsReadyTitle: 'بصری اور وائبریشن الرٹس تیار ہیں',
    alertsReadySub: 'آنے والی کالز پر خودکار فلیش اور وائبریشن',
    testAlertBtn: 'الرٹ آزمائیں',
    liveScenariosTitle: 'لائیو کال منظرنامے',
    liveScenariosSub: 'انٹرایکٹو اے آئی کارڈز',
    scenarioAgaKhan: 'آغا خان وقت',
    scenarioDaraz: 'دراز کوریئر',
    scenarioKelectric: 'کے-الیکٹرک 118',
    scenarioUrduPlumber: 'اردو پلمبر کال',
    scenarioMemoryCheck: 'یادداشت جانچ',
    statusConfirmed: 'تصدیق شدہ',
    noActiveCallTitle: 'کوئی فعال کال نہیں',
    noActiveCallSub: 'ڈائلر سے براہِ راست کیپشن کال شروع کریں یا سُنو اے آئی کو کال سونپیں۔',
    openDialerBtn: 'ڈائلر کھولیں',
    resumeDemoCallBtn: 'ڈیمو کال شروع کریں',
    minimizeToHomeLabel: 'ہوم پر واپس جائیں',
    hdCaptionsBadge: 'ایچ ڈی کیپشنز',
    agentWaitingTitle: 'اے آئی آپ کے جواب کا منتظر ہے',
    agentWaitingSub: 'سُنو نے دوسرے شخص سے تھوڑی دیر انتظار کرنے کو کہا ہے',
    fullViewBtn: 'مکمل منظر',
    cardsBarLabel: 'کارڈز:',
    retryBtn: 'دوبارہ کوشش',
    transcribingLabel: 'لائیو گفتگو تحریر اور ترجمہ ہو رہی ہے...',
    quickReplySlowly: 'براہِ کرم آہستہ بولیں',
    quickReplySms: 'ایس ایم ایس تفصیلات بھیجیں',
    quickReplyThanks: 'شکریہ',
    nextCallerTurnBtn: 'اگلا مکالمہ',
    typeReplyPlaceholder: 'بلند آواز سے بولنے کے لیے جواب لکھیں...',
    speakReplyLabel: 'جواب بلند آواز میں بولیں',
    takeOverCallBtn: 'کال خود سنبھالیں',
    resumeAiBtn: 'اے آئی بحال کریں',
    endCallBtn: 'کال ختم کریں',
    storedInMemoryLabel: 'یادداشت میں محفوظ:',
    preferredDateLabel: 'پسندیدہ تاریخ',
    timeLabel: 'وقت',
    callPausedPrefix: 'کال رُکی ہوئی ہے',
    lastHeardLabel: 'کال کرنے والے سے آخری سنا گیا جملہ',
    approvalRequiredBadge: 'سُنو کے تصدیق کرنے سے پہلے منظوری درکار ہے',
    confirmCommitmentTitle: 'وقت اور فیس کی تصدیق کریں',
    subjectLabel: 'موضوع',
    dateTimeLabel: 'تاریخ اور وقت',
    locationLabel: 'مقام',
    suggestAlternativeLabel: 'یا سُنو کو کوئی متبادل تجویز کریں',
    suggestAlternativePlaceholder: 'مثال: 4:45 شام یا جمعہ کی صبح کا پوچھیں',
    approveConfirmPrefix: 'منظور اور تصدیق کریں',
    sendAlternativeBtn: 'متبادل بھیجیں',
    rejectOfferBtn: 'پیشکش مسترد کریں',
    backToCallHistoryLabel: 'کال ہسٹری پر واپس جائیں',
    callOutcomeTitle: 'کال کا نتیجہ',
    noOutcomeSelected: 'کوئی کال نتیجہ منتخب نہیں۔',
    goToCallHistoryBtn: 'کال ہسٹری پر جائیں',
    goalCompletedBadge: 'مقصد مکمل ہوا',
    confirmedCommitmentsTitle: 'تصدیق شدہ وعدے',
    followUpTitle: 'فالو اپ اور باقی امور',
    addToCalendarBtn: 'کیلنڈر میں شامل کریں',
    addedToCalendarBtn: 'کیلنڈر میں شامل ہو گیا',
    callBackBtn: 'واپس کال کریں',
    fullTranscriptTitle: 'مکمل کال ٹرانسکرپٹ',
    noTranscriptRecorded: 'اس کال کے لیے کوئی تحریری مکالمہ محفوظ نہیں ہوا۔',
    dismissBtn: 'بند کریں',
    incomingRingingHeader: 'آنے والی کال · گھنٹی بج رہی ہے',
    hapticFlashBadge: 'وائبریشن + فلیش',
    incomingDesc:
      'کال کرنے والے کو عام گھنٹی سنائی دیتی ہے۔ آپ کے اٹھاتے ہی سُنو براہِ راست کیپشن شروع کر دیتا ہے، یا آپ کی طرف سے اے آئی بات کرتا ہے۔',
    answerWithSunoBtn: 'سُنو کے ساتھ جواب دیں',
    letAiHandleBtn: 'اے آئی کو سنبھالنے دیں',
    declineCallBtn: 'کال مسترد کریں',
    homeInstallTitle: 'اپنے فون پر سُنو انسٹال کریں',
    homeInstallSub: 'آنے والی کال کے فوری بصری الرٹس حاصل کریں',
    settingsInstallTitle: 'فون پر سُنو انسٹال کریں',
    settingsInstallSub: 'اینڈرائیڈ اور آئی فون ہوم اسکرین سیٹ اپ',
    installReadyBadge: 'انسٹال کے لیے تیار · 4.2 MB',
    installAlreadyInstalledBadge: 'آپ کے فون پر انسٹال ہے',
    installTitle: 'اپنے فون پر سُنو انسٹال کریں',
    installSubtitle:
      'براہِ راست کالنگ، بصری الرٹس، اور اردو و انگریزی کیپشنز کے لیے سُنو کو ہوم اسکرین پر شامل کریں۔',
    installAndroidTab: 'اینڈرائیڈ',
    installIosTab: 'آئی فون (iOS)',
    installAndroidHeading: 'اینڈرائیڈ پر 2 آسان مراحل',
    installAndroidStep1Title: 'نیچے "سُنو ایپ انسٹال کریں" دبائیں',
    installAndroidStep1Desc: 'سُنو براہِ راست آپ کی ہوم اسکرین اور ایپ ڈراور میں شامل ہو جائے گا۔',
    installAndroidStep2Title: 'بصری اور کال اسکرین الرٹس کی اجازت دیں',
    installAndroidStep2Desc: 'تاکہ سائلنٹ موڈ میں بھی آنے والی کال پر اسکرین چمکے اور وائبریشن ہو۔',
    installIosHeading: 'آئی فون ہوم اسکرین پر شامل کریں',
    installIosStep1Title: 'سفاری کا شیئر (Share) بٹن دبائیں',
    installIosStep1Desc: 'اپنی سفاری اسکرین کے نچلے حصے میں موجود آئیکن پر کلک کریں۔',
    installIosStep2Title: '"Add to Home Screen" منتخب کریں',
    installIosStep2Desc: 'کسی بھی وقت ایک ٹیپ سے سُنو کو فل اسکرین کھولیں۔',
    installCarrierNote:
      'جاز، زونگ، ٹیلی نار، یوفون اور پی ٹی سی ایل نمبروں پر کام کرتا ہے۔ دوسرے شخص کو کچھ انسٹال کرنے کی ضرورت نہیں۔',
    installCtaBtn: 'سُنو ایپ انسٹال کریں',
    installOpenAppBtn: 'سُنو انسٹال ہے · ہوم پر جائیں',
    installContinueBrowserBtn: 'براؤزر میں جاری رکھیں',
    installManualHintAndroid:
      'انسٹال مکمل کرنے کے لیے اپنے براؤزر کا مینو (⋮) کھولیں اور "Install app" یا "Add to Home screen" منتخب کریں۔',
    installManualHintIos:
      'سفاری میں نیچے شیئر (Share) بٹن دبائیں، پھر "Add to Home Screen" منتخب کریں۔',
    installSuccessMsg: 'سُنو کامیابی سے ہوم اسکرین پر شامل ہو گیا۔',
    offlineBanner: 'آف لائن موڈ · محفوظ ٹرانسکرپٹس اور یادداشت دستیاب ہیں',
  },
};
