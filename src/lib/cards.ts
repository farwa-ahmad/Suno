/**
 * Turns the cards the voice agent designs during a real call (its ask_user tool, or the approval
 * gate) into the app's DynamicInteractionCard model. Nothing here is hardcoded per scenario: every
 * title, option, field and offer comes from the agent's function call.
 */
import { DynamicInteractionCard } from '../types/suno';

export interface AgentCard {
  type: 'choice' | 'multi_select' | 'form' | 'disclosure' | 'confirm';
  title?: string;
  badge?: string;
  description?: string;
  options?: { label: string; detail?: string }[];
  fields?: { id: string; label: string; type: 'text' | 'number' | 'date' | 'time'; placeholder?: string }[];
  detail?: string;
  offer?: { what?: string; when?: string; where?: string; price?: string };
  urgent?: boolean;
}

export interface QuestionEvent {
  question_id: string;
  kind?: 'question' | 'approval';
  question?: string;
  question_ur?: string;
  their_words?: string;
  options?: string[];
  answer_type?: 'choice' | 'text';
  placeholder?: string;
  card?: AgentCard;
}

const ICONS: Record<AgentCard['type'], string> = {
  choice: 'touch_app',
  multi_select: 'pause_circle',
  form: 'edit_note',
  disclosure: 'shield_person',
  confirm: 'verified_user',
};

/** Older events (without a card) still render: options become a choice card, text questions a form. */
function cardOf(ev: QuestionEvent): AgentCard {
  if (ev.card) return ev.card;
  if (ev.kind === 'approval') return { type: 'confirm', title: ev.question };
  if (ev.answer_type === 'text') {
    return { type: 'form', title: ev.question, fields: [{ id: 'f0', label: ev.question || 'Your answer', type: 'text', placeholder: ev.placeholder }] };
  }
  return { type: 'choice', title: ev.question, options: (ev.options ?? []).map((label) => ({ label })) };
}

export function cardFromQuestion(ev: QuestionEvent, lastHeard?: string): DynamicInteractionCard {
  const c = cardOf(ev);
  const base = {
    id: `q-${ev.question_id}`,
    questionId: ev.question_id,
    kind: ev.kind ?? ('question' as const),
    badgeText: c.badge || 'Your decision',
    badgeIcon: ICONS[c.type] ?? 'touch_app',
    title: c.title || ev.question || 'Suno needs your answer',
    description: c.description || (ev.question && ev.question !== c.title ? ev.question : undefined),
    isUrduRtl: false,
  };

  if (c.type === 'choice') {
    return {
      ...base,
      variant: 'choice',
      options: (c.options ?? []).map((o) => ({ label: o.label, meta: o.detail || undefined, summary: `Chose: ${o.label}`, answer: o.label })),
      tertiaryActionLabel: 'None of these',
      tertiaryAnswer: 'None of these. Ask what else they can offer.',
    };
  }

  if (c.type === 'multi_select') {
    return {
      ...base,
      variant: 'multi_choice_input',
      checkboxOptions: (c.options ?? []).map((o) => o.label),
      customPlaceholder: 'Or type your own instruction...',
      primaryActionLabel: 'Send',
      summaryPrefix: 'You said',
      secondaryActionLabel: 'Not now',
      secondaryAnswer: 'Not now. Ask them to wait a moment.',
    };
  }

  if (c.type === 'disclosure' && c.detail) {
    return {
      ...base,
      variant: 'memory_disclosure',
      memoryHighlight: c.detail,
      primaryActionLabel: 'Allow once',
      primaryAnswer: c.detail,
      tertiaryActionLabel: 'Do not share',
      tertiaryDeclines: true,
    };
  }

  if (c.type === 'form' || c.type === 'disclosure') {
    const fields = c.fields?.length
      ? c.fields
      : [{ id: 'f0', label: c.title || ev.question || 'Your answer', type: 'text' as const, placeholder: ev.placeholder }];
    const value = fields.find((f) => f.type === 'number' || f.type === 'text');
    const date = fields.find((f) => f.type === 'date');
    const time = fields.find((f) => f.type === 'time');
    if (value && !date && !time) {
      // One typed answer: a text box, with "Don't share" next to it.
      return {
        ...base,
        variant: 'multi_choice_input',
        checkboxOptions: [],
        customPlaceholder: value.placeholder || value.label,
        primaryActionLabel: 'Send answer',
        summaryPrefix: value.label,
        textFieldId: value.id,
        secondaryActionLabel: "Don't share",
        secondaryDeclines: true,
      };
    }
    return {
      ...base,
      variant: 'numeric_datetime',
      showNumeric: Boolean(value),
      numericLabel: value?.label,
      numericInputType: value?.type === 'number' ? 'number' : 'text',
      numericDefault: '',
      showDate: Boolean(date),
      dateLabel: date?.label,
      dateDefault: '',
      showTime: Boolean(time),
      timeLabel: time?.label,
      timeDefault: '',
      fieldIds: { numeric: value?.id, date: date?.id, time: time?.id },
      primaryActionLabel: 'Send to agent',
    };
  }

  // confirm (and the approval gate's booking check)
  const offer = c.offer ?? {};
  const approval = ev.kind === 'approval';
  return {
    ...base,
    variant: 'approval',
    description: [offer.what, offer.when, offer.where, offer.price].filter(Boolean).join(' · ') || base.description,
    approvalDetails: {
      subject: offer.what || base.title,
      dateTime: offer.when || '',
      location: offer.where || '',
      amountLabel: offer.price ? 'Fee' : '',
      amountValue: offer.price || '',
      lastHeard,
    },
    primaryActionLabel: 'Approve',
    primaryAnswer: approval ? 'Yes, book it' : 'Yes',
    secondaryActionLabel: 'Counter offer',
    secondaryAnswer: 'Ask if they have a cheaper option or another time',
    tertiaryAnswer: approval ? "No, don't book it" : 'No',
  };
}
