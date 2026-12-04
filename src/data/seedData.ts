import {
  ActiveCallSession,
  CallRecord,
  CallingPreference,
  Contact,
  DynamicInteractionCard,
  LanguageCode,
  MemoryContextChip,
  SunoSettings,
} from '../types/suno';

export const SEED_CONTACTS: Contact[] = [
  {
    id: 'zainab',
    name: 'Zainab (Sister)',
    initials: 'ZA',
    phone: '+92 321 4458920',
    city: 'Karachi',
    languages: 'Urdu & English',
    role: 'Saved contact',
    avatarTone: 'primary',
    defaultMode: 'assisted',
  },
  {
    id: 'aga-khan',
    name: 'Aga Khan Hospital',
    initials: 'AK',
    phone: '+92 21 111 911 911',
    city: 'Karachi',
    languages: 'Urdu & English',
    role: 'Healthcare',
    avatarTone: 'secondary',
    defaultMode: 'ai',
    defaultTask:
      'Book a dermatology follow-up with Dr. Tariq Mahmood for Thursday afternoon after 2:00 PM. Confirm consultation fee before booking.',
  },
  {
    id: 'k-electric',
    name: 'K-Electric Billing (118)',
    initials: 'KE',
    phone: '118',
    city: 'Karachi',
    languages: 'Urdu & English',
    role: 'Utility Support',
    avatarTone: 'tertiary',
    defaultMode: 'ai',
    defaultTask:
      'Submit current meter reading (18420 kWh) and schedule a meter inspection visit for tomorrow morning.',
  },
  {
    id: 'daraz-rider',
    name: 'Daraz Express Rider',
    initials: 'DR',
    phone: '+92 312 8894012',
    city: 'Karachi',
    languages: 'Urdu',
    role: 'Courier Delivery',
    avatarTone: 'secondary',
    defaultMode: 'assisted',
    defaultTask: 'Coordinate COD parcel delivery (PKR 1,450) with the gate guard.',
  },
  {
    id: 'plumber-tariq',
    name: 'Tariq Plumber',
    initials: 'TP',
    phone: '+92 333 2190441',
    city: 'Karachi',
    languages: 'Urdu',
    role: 'Home Repair',
    avatarTone: 'tertiary',
    defaultMode: 'ai',
    defaultTask: 'Confirm kitchen pipe repair visit and get total cost estimate before approving.',
  },
];

export const SEED_CALL_HISTORY: CallRecord[] = [
  {
    id: 'call-aga-khan',
    contactName: 'Aga Khan Hospital',
    contactNumber: '+92 21 111 911 911',
    direction: 'outgoing',
    mode: 'ai',
    timestampLabel: 'Today, 2:15 PM',
    duration: '02:41',
    badgeText: 'Booked',
    badgeVariant: 'success',
    badgeIcon: 'check_circle',
    shortSummary: 'AI booked Thu 3:30 PM · PKR 2,500',
    outcomeTitle: 'Appointment booked with Dr. Tariq',
    outcomeSummary:
      'Suno confirmed your Thursday 3:30 PM dermatology follow-up after you approved the PKR 2,500 consultation fee.',
    commitments: [
      { icon: 'event_available', text: 'Thu, 14 Dec at 3:30 PM · Clinic 2' },
      { icon: 'payments', text: 'Fee PKR 2,500 payable at reception' },
    ],
    followUpNote: 'Bring previous prescription slip (SMS token #AK-904 pending).',
    transcript: [
      {
        speakerLabel: 'Suno AI',
        tone: 'primary',
        text: "Assalam-o-Alaikum, calling on behalf of Bilal Ahmed (MR #482910) for Dr. Tariq's Thursday appointment.",
      },
      {
        speakerLabel: 'Receptionist',
        tone: 'surface',
        text: 'Wa-alaikum Assalam, 3:30 PM or 4:45 PM is open. Fee is PKR 2,500.',
      },
      {
        speakerLabel: 'You (Approved)',
        tone: 'secondary',
        text: 'Confirmed Thu 3:30 PM · PKR 2,500.',
      },
      {
        speakerLabel: 'Receptionist',
        tone: 'surface',
        text: 'Booked! Please arrive 15 minutes early with your previous slip.',
      },
    ],
  },
  {
    id: 'call-daraz',
    contactName: 'Daraz Express Rider',
    contactNumber: '+92 312 8894012',
    direction: 'incoming',
    mode: 'assisted',
    timestampLabel: 'Today, 11:40 AM',
    duration: '01:48',
    badgeText: 'Assisted',
    badgeVariant: 'secondary',
    badgeIcon: 'closed_caption',
    shortSummary: 'Typed reply: "Leave parcel with gate guard"',
    outcomeTitle: 'Parcel handed over to gate guard',
    outcomeSummary:
      'You answered with live captions and instructed the Daraz Express rider to leave the COD parcel (PKR 1,450) with Aslam at the gate.',
    commitments: [
      { icon: 'local_shipping', text: 'Parcel delivered to Gate Guard (Aslam)' },
      { icon: 'payments', text: 'COD PKR 1,450 settled at gate' },
    ],
    followUpNote: 'Confirm parcel condition when back home at Clifton Block 4.',
    transcript: [
      {
        speakerLabel: 'Daraz Rider',
        tone: 'surface',
        text: 'Assalam-o-Alaikum sir, I am outside Clifton Block 4 gate with your Daraz COD parcel for PKR 1,450.',
      },
      {
        speakerLabel: 'You (Spoken aloud)',
        tone: 'secondary',
        text: 'Please leave the parcel with gate guard Aslam. He has the cash.',
      },
      {
        speakerLabel: 'Daraz Rider',
        tone: 'surface',
        text: 'Ji theek hai sir, I have handed it over and collected the amount. Shukriya!',
      },
    ],
  },
  {
    id: 'call-kelectric',
    contactName: 'K-Electric Billing (118)',
    contactNumber: '118',
    direction: 'outgoing',
    mode: 'ai',
    timestampLabel: 'Yesterday',
    duration: '04:12',
    badgeText: 'Follow-up',
    badgeVariant: 'warning',
    badgeIcon: 'schedule',
    shortSummary: 'Ticket #KE-88412 logged · Callback expected tomorrow',
    outcomeTitle: 'Inspection ticket #KE-88412 created',
    outcomeSummary:
      'Suno AI submitted your meter reading (18,420 kWh) and requested a technician visit for 11:00 AM tomorrow.',
    commitments: [
      { icon: 'confirmation_number', text: 'Complaint Ticket #KE-88412 logged' },
      { icon: 'event_available', text: 'Inspection window: 15 Dec · 11:00 AM' },
    ],
    followUpNote: 'K-Electric team will send an SMS confirmation 30 minutes before arrival.',
    transcript: [
      {
        speakerLabel: 'Suno AI',
        tone: 'primary',
        text: 'Assalam-o-Alaikum, calling for Bilal Ahmed regarding Clifton Block 4 meter reading verification.',
      },
      {
        speakerLabel: 'K-Electric Agent',
        tone: 'surface',
        text: 'Please confirm the current kWh reading and preferred time slot.',
      },
      {
        speakerLabel: 'You (Submitted)',
        tone: 'secondary',
        text: 'Meter reading 18,420 kWh · Preferred inspection 15 Dec at 11:00 AM.',
      },
      {
        speakerLabel: 'K-Electric Agent',
        tone: 'surface',
        text: 'Thank you. Your ticket number is KE-88412. A team will visit tomorrow.',
      },
    ],
  },
  {
    id: 'call-zainab-missed',
    contactName: 'Zainab (Sister)',
    contactNumber: '+92 321 4458920',
    direction: 'missed',
    mode: 'missed',
    timestampLabel: 'Yesterday, 8:05 PM',
    duration: '00:00',
    badgeText: 'Missed',
    badgeVariant: 'error',
    badgeIcon: 'call_missed',
    shortSummary: 'Tap to call back with live captions',
    outcomeTitle: 'Missed call from Zainab (Sister)',
    outcomeSummary: 'You missed an incoming call from Zainab. Call back with live Urdu & English captions.',
    commitments: [],
    followUpNote: 'Zainab is currently calling again — check Incoming Call alert.',
    transcript: [],
  },
];

export const SEED_MEMORY_CHIPS: MemoryContextChip[] = [
  { id: 'mem-name', label: 'Name: Bilal Ahmed', value: 'Bilal Ahmed', defaultIncluded: true },
  { id: 'mem-mr', label: 'MR #482910', value: 'Aga Khan MR #482910', defaultIncluded: true },
  { id: 'mem-addr', label: 'Home address', value: 'Flat 4B, Clifton Block 4, Karachi', defaultIncluded: false },
];

export const SEED_PREFERENCES: CallingPreference[] = [
  { id: 'pref-1', text: 'Prefer afternoon appointments (after 2 PM)' },
  { id: 'pref-2', text: 'Always request SMS confirmation' },
];

export const SEED_SETTINGS: SunoSettings = {
  voicePersona: 'Zaid (Calm, Urdu/Eng)',
  speakingPace: '1.0x Normal',
  cameraFlashAlert: true,
  strongVibrationPause: true,
  saveTranscripts30Days: true,
  monthlyMinutesUsed: 42,
  monthlyMinutesLimit: 150,
  speakAloudWithBrowserTts: true,
  captionScript: 'roman',
};

export function getPresetCards(lang: LanguageCode = 'en'): Record<string, DynamicInteractionCard> {
  if (lang === 'ur') {
    return {
      aga_khan: {
        id: 'card-aga-khan',
        variant: 'choice',
        badgeText: 'وقت منتخب کریں اور فیس منظور کریں',
        badgeIcon: 'touch_app',
        title: 'سُنو جمعرات کا کون سا وقت کنفرم کرے؟',
        description:
          'اس میں استقبالیہ پر 2,500 روپے کی فیس شامل ہے (آپ کی 2,000 روپے کی خودکار حد سے زیادہ)۔',
        options: [
          {
            label: 'جمعرات، 14 دسمبر · 3:30 PM',
            meta: 'PKR 2,500',
            summary: 'تصدیق شدہ: جمعرات 3:30 PM · PKR 2,500',
          },
          {
            label: 'جمعرات، 14 دسمبر · 4:45 PM',
            meta: 'PKR 2,500',
            summary: 'تصدیق شدہ: جمعرات 4:45 PM · PKR 2,500',
          },
        ],
        secondaryActionLabel: 'جمعہ کا پوچھیں',
        tertiaryActionLabel: 'مسترد کریں',
        approvalDetails: {
          subject: 'ڈاکٹر طارق محمود',
          dateTime: 'جمعرات، 14 دسمبر · 3:30 PM',
          location: 'کلینک 2، مین کیمپس',
          amountLabel: 'مشاورتی فیس',
          amountValue: 'PKR 2,500',
          lastHeard:
            '"ڈاکٹر طارق کی فیس استقبالیہ پر 2,500 روپے ہے۔ جمعرات 3:30 بجے کا وقت خالی ہے، اگر آپ کہیں تو بک کر دوں؟"',
        },
      },
      daraz_courier: {
        id: 'card-daraz',
        variant: 'multi_choice_input',
        badgeText: 'اے آئی منتظر · دراز رائیڈر',
        badgeIcon: 'pause_circle',
        title: 'رائیڈر آپ کا پارسل کہاں چھوڑے؟',
        description: 'رائیڈر کلفٹن بلاک 4 گیٹ پر 1,450 روپے کے COD پارسل کے ساتھ موجود ہے۔',
        checkboxOptions: [
          'گیٹ گارڈ (اسلم) کے پاس چھوڑ دیں',
          'گارڈ سے نقد رقم وصول کرنے کو کہیں',
        ],
        customPlaceholder: 'یا کوئی خاص ہدایت لکھیں...',
        primaryActionLabel: 'رائیڈر کو بتائیں',
        secondaryActionLabel: 'وقت تبدیل کریں',
      },
      kelectric_input: {
        id: 'card-kelectric',
        variant: 'numeric_datetime',
        badgeText: 'معلومات درکار · کے-الیکٹرک (118)',
        badgeIcon: 'edit_note',
        title: 'میٹر ریڈنگ اور معائنے کا پسندیدہ وقت درج کریں',
        numericLabel: 'موجودہ میٹر ریڈنگ (kWh)',
        numericDefault: '18420',
        dateDefault: '2026-12-15',
        timeDefault: '11:00',
        primaryActionLabel: 'تفصیلات نمائندے کو بھیجیں',
      },
      memory_disclosure: {
        id: 'card-memory-check',
        variant: 'memory_disclosure',
        badgeText: 'یادداشت شیئر کرنے کی جانچ',
        badgeIcon: 'shield_person',
        title: 'کیا آپ کا محفوظ شدہ گھر کا پتہ شیئر کیا جائے؟',
        memoryHighlight: 'فلیٹ 4B، کلفٹن بلاک 4، کراچی',
        primaryActionLabel: 'ایک بار اجازت دیں',
        tertiaryActionLabel: 'شیئر نہ کریں',
      },
      urdu_plumber: {
        id: 'card-urdu-plumber',
        variant: 'approval',
        isUrduRtl: true,
        badgeText: 'اے آئی آپ کے جواب کا منتظر ہے',
        badgeIcon: 'pause_circle',
        title: 'کیا پلمبر کے 3,200 روپے کے بل کی منظوری دی جائے؟',
        description: 'پلمبر نے پائپ کی مرمت اور پرزوں کے لیے 3,200 روپے بتائے ہیں۔',
        primaryActionLabel: 'منظور کریں',
        secondaryActionLabel: 'کم قیمت پیش کریں',
        approvalDetails: {
          subject: 'طارق پلمبر — پائپ کی مرمت',
          dateTime: 'آج شام 5:00 بجے',
          location: 'کلفٹن بلاک 4، کراچی',
          amountLabel: 'کل بل',
          amountValue: 'PKR 3,200',
          lastHeard: 'پلمبر نے پائپ کی مرمت اور پرزوں کے لیے 3,200 روپے بتائے ہیں۔',
        },
      },
    };
  }

  return PRESET_CARDS;
}

export const PRESET_CARDS: Record<string, DynamicInteractionCard> = {
  aga_khan: {
    id: 'card-aga-khan',
    variant: 'choice',
    badgeText: 'Choose slot & approve fee',
    badgeIcon: 'touch_app',
    title: 'Which Thursday slot should Suno confirm?',
    description: 'Includes PKR 2,500 consultation fee payable at reception (above your PKR 2,000 auto-limit).',
    options: [
      { label: 'Thu, 14 Dec · 3:30 PM', meta: 'PKR 2,500', summary: 'Confirmed Thu 3:30 PM · PKR 2,500' },
      { label: 'Thu, 14 Dec · 4:45 PM', meta: 'PKR 2,500', summary: 'Confirmed Thu 4:45 PM · PKR 2,500' },
    ],
    secondaryActionLabel: 'Ask for Friday',
    tertiaryActionLabel: 'Decline',
    approvalDetails: {
      subject: 'Dr. Tariq Mahmood',
      dateTime: 'Thu, 14 Dec · 3:30 PM',
      location: 'Clinic 2, Main Campus',
      amountLabel: 'Consultation fee',
      amountValue: 'PKR 2,500',
      lastHeard:
        "\"Dr. Tariq's fee is PKR 2,500 at reception. Thursday 3:30 PM is available if you'd like me to lock it in.\"",
    },
  },
  daraz_courier: {
    id: 'card-daraz',
    variant: 'multi_choice_input',
    badgeText: 'Agent waiting · Daraz Rider',
    badgeIcon: 'pause_circle',
    title: 'Where should the rider leave your parcel?',
    description: 'Rider is at your Clifton Block 4 gate with COD parcel (PKR 1,450).',
    checkboxOptions: [
      'Leave with gate guard (Aslam)',
      'Ask him to collect cash from guard',
    ],
    customPlaceholder: 'Or type a custom instruction...',
    primaryActionLabel: 'Tell rider',
    secondaryActionLabel: 'Reschedule',
  },
  kelectric_input: {
    id: 'card-kelectric',
    variant: 'numeric_datetime',
    badgeText: 'Input needed · K-Electric (118)',
    badgeIcon: 'edit_note',
    title: 'Enter meter reading & preferred inspection time',
    numericLabel: 'Current meter reading (kWh)',
    numericDefault: '18420',
    dateDefault: '2026-12-15',
    timeDefault: '11:00',
    primaryActionLabel: 'Submit details to agent',
  },
  memory_disclosure: {
    id: 'card-memory-check',
    variant: 'memory_disclosure',
    badgeText: 'Memory disclosure check',
    badgeIcon: 'shield_person',
    title: 'Share your saved home address?',
    memoryHighlight: 'Flat 4B, Clifton Block 4, Karachi',
    primaryActionLabel: 'Allow once',
    tertiaryActionLabel: 'Do not share',
  },
  urdu_plumber: {
    id: 'card-urdu-plumber',
    variant: 'approval',
    isUrduRtl: true,
    badgeText: 'اے آئی آپ کے جواب کا منتظر ہے',
    badgeIcon: 'pause_circle',
    title: 'کیا پلمبر کے 3,200 روپے کے بل کی منظوری دی جائے؟',
    description: 'پلمبر نے پائپ کی مرمت اور پرزوں کے لیے 3,200 روپے بتائے ہیں۔',
    primaryActionLabel: 'منظور کریں',
    secondaryActionLabel: 'کم قیمت پیش کریں',
    approvalDetails: {
      subject: 'طارق پلمبر — پائپ کی مرمت',
      dateTime: 'آج شام 5:00 بجے',
      location: 'کلفٹن بلاک 4، کراچی',
      amountLabel: 'کل بل',
      amountValue: 'PKR 3,200',
      lastHeard: 'پلمبر نے پائپ کی مرمت اور پرزوں کے لیے 3,200 روپے بتائے ہیں۔',
    },
  },
};

export function createInitialAgaKhanCall(lang: LanguageCode = 'en'): ActiveCallSession {
  const cards = getPresetCards(lang);
  if (lang === 'ur') {
    return {
      id: `active-${Date.now()}`,
      contactName: 'آغا خان ہسپتال',
      contactNumber: '+92 21 111 911 911',
      mode: 'ai',
      language: 'Urdu + Eng',
      taskPrompt:
        'Book a dermatology follow-up with Dr. Tariq Mahmood for Thursday afternoon after 2:00 PM. Confirm consultation fee before booking.',
      elapsedSeconds: 134,
      isPaused: true,
      isTakenOver: false,
      lastHeardQuote:
        '"ڈاکٹر طارق کی فیس استقبالیہ پر 2,500 روپے ہے۔ جمعرات 3:30 بجے کا وقت خالی ہے، اگر آپ کہیں تو بک کر دوں؟"',
      transcript: [
        {
          id: 't-1',
          speaker: 'caller',
          speakerLabel: 'استقبالیہ · 01:42',
          timestamp: '01:42',
          textEn:
            'Dr. Tariq has Thursday at 3:30 PM or 4:45 PM. Consultation fee is PKR 2,500. Which slot should I book for Bilal Ahmed?',
          textUr: 'جمعرات کو سہ پہر 3:30 یا 4:45 کا وقت خالی ہے۔ فیس 2,500 روپے ہے۔ بلال احمد کے لیے کون سا وقت بک کروں؟',
        },
        {
          id: 't-2',
          speaker: 'decision',
          speakerLabel: 'یادداشت سے MR #482910 شیئر کیا گیا',
          timestamp: '01:18',
          textEn: 'یادداشت سے MR #482910 شیئر کیا گیا',
        },
        {
          id: 't-3',
          speaker: 'ai',
          speakerLabel: 'سُنو اے آئی (بلند آواز میں) · 01:55',
          timestamp: '01:55',
          textEn: '"ایک لمحہ انتظار فرمائیں، میں بلال سے وقت اور فیس کی تصدیق کر لوں۔"',
        },
      ],
      activeCard: cards.aga_khan,
    };
  }

  return {
    id: `active-${Date.now()}`,
    contactName: 'Aga Khan Hospital',
    contactNumber: '+92 21 111 911 911',
    mode: 'ai',
    language: 'Urdu + Eng',
    taskPrompt:
      'Book a dermatology follow-up with Dr. Tariq Mahmood for Thursday afternoon after 2:00 PM. Confirm consultation fee before booking.',
    elapsedSeconds: 134, // 02:14 matching the Stitch design
    isPaused: true,
    isTakenOver: false,
    lastHeardQuote:
      "\"Dr. Tariq's fee is PKR 2,500 at reception. Thursday 3:30 PM is available if you'd like me to lock it in.\"",
    transcript: [
      {
        id: 't-1',
        speaker: 'caller',
        speakerLabel: 'Receptionist · 01:42',
        timestamp: '01:42',
        textEn:
          'Dr. Tariq has Thursday at 3:30 PM or 4:45 PM. Consultation fee is PKR 2,500. Which slot should I book for Bilal Ahmed?',
        textUr: 'جمعرات کو سہ پہر 3:30 یا 4:45 کا وقت خالی ہے۔ فیس 2,500 روپے ہے۔',
      },
      {
        id: 't-2',
        speaker: 'decision',
        speakerLabel: 'Shared MR #482910 from memory',
        timestamp: '01:18',
        textEn: 'Shared MR #482910 from memory',
      },
      {
        id: 't-3',
        speaker: 'ai',
        speakerLabel: 'Suno AI (Spoken aloud) · 01:55',
        timestamp: '01:55',
        textEn: '"One moment please, let me confirm the time and fee with Bilal."',
      },
    ],
    activeCard: cards.aga_khan,
  };
}

export function createScenarioCall(
  presetKey: 'daraz_courier' | 'kelectric_input' | 'memory_disclosure' | 'urdu_plumber',
  lang: LanguageCode = 'en'
): ActiveCallSession {
  const cards = getPresetCards(lang);

  if (presetKey === 'daraz_courier') {
    if (lang === 'ur') {
      return {
        id: `active-${Date.now()}`,
        contactName: 'دراز ایکسپریس رائیڈر',
        contactNumber: '+92 312 8894012',
        mode: 'ai',
        language: 'Urdu + Eng',
        taskPrompt: 'Coordinate COD parcel delivery (PKR 1,450) at Clifton Block 4 gate.',
        elapsedSeconds: 42,
        isPaused: true,
        isTakenOver: false,
        lastHeardQuote:
          '"السلام علیکم، میں کلفٹن بلاک 4 گیٹ پر بلال صاحب کا 1,450 روپے کا دراز پارسل لے کر کھڑا ہوں۔"',
        transcript: [
          {
            id: 't-d1',
            speaker: 'caller',
            speakerLabel: 'دراز رائیڈر · 00:28',
            timestamp: '00:28',
            textEn:
              'Assalam-o-Alaikum, I am at your Clifton Block 4 gate with a Cash on Delivery parcel of PKR 1,450. Where should I leave it?',
            textUr: 'السلام علیکم، میں کلفٹن بلاک 4 گیٹ پر 1,450 روپے کا پارسل لے کر کھڑا ہوں۔ پارسل کہاں دوں؟',
          },
          {
            id: 't-d2',
            speaker: 'ai',
            speakerLabel: 'سُنو اے آئی (بلند آواز میں) · 00:39',
            timestamp: '00:39',
            textEn: '"براہِ کرم ایک لمحہ انتظار کریں، میں بلال سے ڈیلیوری کی ہدایت پوچھ کر بتاتا ہوں۔"',
          },
        ],
        activeCard: cards.daraz_courier,
      };
    }

    return {
      id: `active-${Date.now()}`,
      contactName: 'Daraz Express Rider',
      contactNumber: '+92 312 8894012',
      mode: 'ai',
      language: 'Urdu + Eng',
      taskPrompt: 'Coordinate COD parcel delivery (PKR 1,450) at Clifton Block 4 gate.',
      elapsedSeconds: 42,
      isPaused: true,
      isTakenOver: false,
      lastHeardQuote:
        '"Assalam-o-Alaikum, I am outside Clifton Block 4 gate with Bilal sahib\'s Daraz COD parcel for PKR 1,450."',
      transcript: [
        {
          id: 't-d1',
          speaker: 'caller',
          speakerLabel: 'Daraz Rider · 00:28',
          timestamp: '00:28',
          textEn:
            'Assalam-o-Alaikum, I am at your Clifton Block 4 gate with a Cash on Delivery parcel of PKR 1,450. Where should I leave it?',
          textUr: 'السلام علیکم، میں کلفٹن بلاک 4 گیٹ پر 1,450 روپے کا پارسل لے کر کھڑا ہوں۔ پارسل کہاں دوں؟',
        },
        {
          id: 't-d2',
          speaker: 'ai',
          speakerLabel: 'Suno AI (Spoken aloud) · 00:39',
          timestamp: '00:39',
          textEn: '"Please hold one moment while I check Bilal\'s delivery instructions."',
        },
      ],
      activeCard: cards.daraz_courier,
    };
  }

  if (presetKey === 'kelectric_input') {
    if (lang === 'ur') {
      return {
        id: 'active-' + Date.now(),
        contactName: 'کے-الیکٹرک بلنگ (118)',
        contactNumber: '118',
        mode: 'ai',
        language: 'Urdu + Eng',
        taskPrompt: 'Submit meter reading and schedule inspection visit.',
        elapsedSeconds: 95,
        isPaused: true,
        isTakenOver: false,
        lastHeardQuote: '"براہِ کرم اپنی موجودہ میٹر ریڈنگ (kWh) اور معائنے کی پسندیدہ تاریخ و وقت بتائیں۔"',
        transcript: [
          {
            id: 't-k1',
            speaker: 'caller',
            speakerLabel: 'کے-الیکٹرک نمائندہ · 01:20',
            timestamp: '01:20',
            textEn:
              'To log your billing review ticket, please share your current meter reading in kWh and your preferred inspection date and time.',
            textUr: 'اپنی شکایت درج کرانے کے لیے موجودہ میٹر ریڈنگ اور معائنے کا وقت بتائیں۔',
          },
        ],
        activeCard: cards.kelectric_input,
      };
    }

    return {
      id: 'active-' + Date.now(),
      contactName: 'K-Electric Billing (118)',
      contactNumber: '118',
      mode: 'ai',
      language: 'Urdu + Eng',
      taskPrompt: 'Submit meter reading and schedule inspection visit.',
      elapsedSeconds: 95,
      isPaused: true,
      isTakenOver: false,
      lastHeardQuote: '"Please provide your current kWh meter reading and preferred inspection date and time."',
      transcript: [
        {
          id: 't-k1',
          speaker: 'caller',
          speakerLabel: 'K-Electric Agent · 01:20',
          timestamp: '01:20',
          textEn:
            'To log your billing review ticket, please share your current meter reading in kWh and your preferred inspection date and time.',
          textUr: 'اپنی شکایت درج کرانے کے لیے موجودہ میٹر ریڈنگ اور معائنے کا وقت بتائیں۔',
        },
      ],
      activeCard: cards.kelectric_input,
    };
  }

  if (presetKey === 'memory_disclosure') {
    if (lang === 'ur') {
      return {
        id: 'active-' + Date.now(),
        contactName: 'دراز ایکسپریس رائیڈر',
        contactNumber: '+92 312 8894012',
        mode: 'ai',
        language: 'Urdu + Eng',
        taskPrompt: 'Confirm delivery location without exposing home address automatically.',
        elapsedSeconds: 36,
        isPaused: true,
        isTakenOver: false,
        lastHeardQuote: '"کیا آپ اپنا درست فلیٹ اور بلاک نمبر بتا سکتے ہیں؟"',
        transcript: [
          {
            id: 't-m1',
            speaker: 'caller',
            speakerLabel: 'رائیڈر · 00:25',
            timestamp: '00:25',
            textEn: 'Could you confirm the exact flat and street address for delivery?',
            textUr: 'براہ کرم ڈیلیوری کے لیے اپنا درست فلیٹ اور پتہ بتا دیں۔',
          },
        ],
        activeCard: cards.memory_disclosure,
      };
    }

    return {
      id: 'active-' + Date.now(),
      contactName: 'Daraz Express Rider',
      contactNumber: '+92 312 8894012',
      mode: 'ai',
      language: 'Urdu + Eng',
      taskPrompt: 'Confirm delivery location without exposing home address automatically.',
      elapsedSeconds: 36,
      isPaused: true,
      isTakenOver: false,
      lastHeardQuote: '"Can you tell me your exact flat and block number?"',
      transcript: [
        {
          id: 't-m1',
          speaker: 'caller',
          speakerLabel: 'Rider · 00:25',
          timestamp: '00:25',
          textEn: 'Could you confirm the exact flat and street address for delivery?',
          textUr: 'براہ کرم ڈیلیوری کے لیے اپنا درست فلیٹ اور پتہ بتا دیں۔',
        },
      ],
      activeCard: cards.memory_disclosure,
    };
  }

  // urdu_plumber
  return {
    id: 'active-' + Date.now(),
    contactName: lang === 'ur' ? 'طارق پلمبر' : 'Tariq Plumber',
    contactNumber: '+92 333 2190441',
    mode: 'ai',
    language: 'Urdu only',
    taskPrompt: 'Confirm kitchen pipe repair cost before approving.',
    elapsedSeconds: 78,
    isPaused: true,
    isTakenOver: false,
    lastHeardQuote: 'پلمبر نے پائپ کی مرمت اور پرزوں کے لیے 3,200 روپے بتائے ہیں۔',
    transcript: [
      {
        id: 't-u1',
        speaker: 'caller',
        speakerLabel: lang === 'ur' ? 'طارق پلمبر · 01:05' : 'Tariq Plumber · 01:05',
        timestamp: '01:05',
        textEn: 'The pipe repair and replacement fittings will cost PKR 3,200 in total. Should I proceed?',
        textUr: 'پلمبر نے پائپ کی مرمت اور پرزوں کے لیے 3,200 روپے بتائے ہیں۔ کیا کام شروع کروں؟',
      },
    ],
    activeCard: cards.urdu_plumber,
  };
}
