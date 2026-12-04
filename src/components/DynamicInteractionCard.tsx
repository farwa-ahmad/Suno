import React, { useState } from 'react';
import { useSuno } from '../context/SunoContext';
import { DynamicInteractionCard as CardModel } from '../types/suno';

interface DynamicInteractionCardProps {
  card: CardModel;
  onResolve: (summary: string, spokenInstruction?: string) => void;
  disabled?: boolean;
}

export function DynamicInteractionCard({ card, onResolve, disabled }: DynamicInteractionCardProps) {
  const { t, lang } = useSuno();
  const isUr = lang === 'ur' || Boolean(card.isUrduRtl);

  const [selectedChecks, setSelectedChecks] = useState<string[]>(
    card.checkboxOptions && card.checkboxOptions.length > 0 ? [card.checkboxOptions[0]] : []
  );
  const [customInput, setCustomInput] = useState('');
  const [numericValue, setNumericValue] = useState(card.numericDefault || '18420');
  const [dateValue, setDateValue] = useState(card.dateDefault || '2026-12-15');
  const [timeValue, setTimeValue] = useState(card.timeDefault || '11:00');

  const toggleCheck = (label: string) => {
    setSelectedChecks((prev) =>
      prev.includes(label) ? prev.filter((item) => item !== label) : [...prev, label]
    );
  };

  // 1. Memory & Privacy Disclosure Confirmation
  if (card.variant === 'memory_disclosure') {
    return (
      <article
        dir={card.isUrduRtl ? 'rtl' : undefined}
        lang={card.isUrduRtl ? 'ur' : undefined}
        className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-primary dark:border-dark-primary p-gutter-lg flex flex-col gap-gutter-md"
      >
        <header className="flex flex-col gap-gutter-xs">
          <span className="inline-flex items-center gap-1 font-label text-label-sm text-light-primary dark:text-dark-primary bg-light-surface-container-low dark:bg-dark-surface-container-low px-2.5 py-1 rounded-full w-fit border border-light-primary/20 dark:border-dark-primary/20">
            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
              {card.badgeIcon || 'shield_person'}
            </span>
            {card.badgeText}
          </span>
          <h3 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
            {card.title}
          </h3>
          {card.memoryHighlight && (
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {t.storedInMemoryLabel}{' '}
              <strong className="text-light-on-surface dark:text-dark-on-surface">{card.memoryHighlight}</strong>
            </p>
          )}
        </header>
        <footer className="flex gap-gutter-sm">
          <button
            type="button"
            disabled={disabled}
            onClick={() =>
              onResolve(
                isUr
                  ? `شیئر کرنے کی اجازت دی گئی: ${card.memoryHighlight || 'محفوظ معلومات'}`
                  : `Allowed sharing: ${card.memoryHighlight || 'Saved info'}`,
                card.memoryHighlight
                  ? isUr
                    ? `میرا پتہ ${card.memoryHighlight} ہے۔`
                    : `My address is ${card.memoryHighlight}.`
                  : isUr
                  ? 'جی ہاں، آپ یہ تفصیل شیئر کر سکتے ہیں۔'
                  : 'Yes, you may share that detail.'
              )
            }
            className="flex-1 min-h-[48px] px-4 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md hover:bg-light-primary-container dark:hover:bg-dark-primary-container dark:hover:text-dark-on-primary-container disabled:opacity-50"
          >
            {card.primaryActionLabel || (isUr ? 'ایک بار اجازت دیں' : 'Allow once')}
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() =>
              onResolve(
                isUr ? 'گھر کا پتہ شیئر کرنے سے منع کر دیا گیا' : 'Declined sharing saved address',
                isUr
                  ? 'براہِ کرم گھر کا پتہ شیئر نہ کریں؛ پارسل مرکزی گیٹ پر چھوڑ دیں۔'
                  : 'Please do not share the home address; just leave it at the main gate.'
              )
            }
            className="min-h-[48px] px-4 rounded-full bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container font-label text-label-md disabled:opacity-50"
          >
            {card.tertiaryActionLabel || (isUr ? 'شیئر نہ کریں' : 'Do not share')}
          </button>
        </footer>
      </article>
    );
  }

  // 2. Multi-field Numeric + Date/Time Inputs (K-Electric)
  if (card.variant === 'numeric_datetime') {
    return (
      <article
        dir={card.isUrduRtl ? 'rtl' : undefined}
        lang={card.isUrduRtl ? 'ur' : undefined}
        className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border-2 border-warning dark:border-dark-tertiary p-gutter-lg flex flex-col gap-gutter-md"
      >
        <header className="flex flex-col gap-gutter-xs">
          <span className="inline-flex items-center gap-1 font-label text-label-sm text-on-warning-container dark:text-dark-on-tertiary-container bg-warning-container dark:bg-dark-tertiary-container px-2.5 py-1 rounded-full w-fit">
            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
              {card.badgeIcon || 'edit_note'}
            </span>
            {card.badgeText}
          </span>
          <h3 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
            {card.title}
          </h3>
        </header>
        <div className="grid grid-cols-1 gap-gutter-sm">
          <label className="flex flex-col gap-1">
            <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {card.numericLabel || (isUr ? 'موجودہ میٹر ریڈنگ (kWh)' : 'Current meter reading (kWh)')}
            </span>
            <input
              type="number"
              inputMode="numeric"
              dir="ltr"
              value={numericValue}
              onChange={(e) => setNumericValue(e.target.value)}
              className="min-h-[44px] rounded-md border border-light-outline dark:border-dark-outline bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest px-3 font-mono text-mono-md text-light-on-surface dark:text-dark-on-surface tabular-nums focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
            />
          </label>
          <div className="grid grid-cols-2 gap-gutter-sm">
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {t.preferredDateLabel}
              </span>
              <input
                type="date"
                dir="ltr"
                value={dateValue}
                onChange={(e) => setDateValue(e.target.value)}
                className="min-h-[44px] rounded-md border border-light-outline dark:border-dark-outline bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest px-3 font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {t.timeLabel}
              </span>
              <input
                type="time"
                dir="ltr"
                value={timeValue}
                onChange={(e) => setTimeValue(e.target.value)}
                className="min-h-[44px] rounded-md border border-light-outline dark:border-dark-outline bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest px-3 font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
              />
            </label>
          </div>
        </div>
        <button
          type="button"
          disabled={disabled}
          onClick={() =>
            onResolve(
              isUr
                ? `ریڈنگ جمع کرائی گئی: ${numericValue} kWh · ${dateValue} ${timeValue}`
                : `Submitted reading ${numericValue} kWh · ${dateValue} ${timeValue}`,
              isUr
                ? `موجودہ میٹر ریڈنگ ${numericValue} کلوواٹ آور ہے، اور ہم ${dateValue} کو ${timeValue} بجے معائنہ چاہتے ہیں۔`
                : `The current meter reading is ${numericValue} kilowatt hours, and we prefer inspection on ${dateValue} at ${timeValue}.`
            )
          }
          className="w-full min-h-[48px] px-4 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg hover:bg-light-primary-container dark:hover:bg-dark-primary-container dark:hover:text-dark-on-primary-container disabled:opacity-50"
        >
          {card.primaryActionLabel || (isUr ? 'تفصیلات نمائندے کو بھیجیں' : 'Submit details to agent')}
        </button>
      </article>
    );
  }

  // 3. Multiple-choice + Custom Response (Daraz Courier)
  if (card.variant === 'multi_choice_input') {
    const checkboxes =
      card.checkboxOptions ??
      (isUr
        ? ['گیٹ گارڈ (اسلم) کے پاس چھوڑ دیں', 'گارڈ سے نقد رقم وصول کرنے کو کہیں']
        : ['Leave with gate guard (Aslam)', 'Ask him to collect cash from guard']);
    return (
      <article
        dir={card.isUrduRtl ? 'rtl' : undefined}
        lang={card.isUrduRtl ? 'ur' : undefined}
        className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border-2 border-warning dark:border-dark-tertiary p-gutter-lg flex flex-col gap-gutter-md"
      >
        <header className="flex flex-col gap-gutter-xs">
          <span className="inline-flex items-center gap-1 font-label text-label-sm text-on-warning-container dark:text-dark-on-tertiary-container bg-warning-container dark:bg-dark-tertiary-container px-2.5 py-1 rounded-full w-fit">
            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
              {card.badgeIcon || 'pause_circle'}
            </span>
            {card.badgeText}
          </span>
          <h3 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
            {card.title}
          </h3>
          {card.description && (
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {card.description}
            </p>
          )}
        </header>
        <div className="flex flex-col gap-gutter-xs">
          {checkboxes.map((opt) => (
            <label
              key={opt}
              className="min-h-[44px] px-3.5 py-2 rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant flex items-center gap-gutter-sm cursor-pointer"
            >
              <input
                type="checkbox"
                checked={selectedChecks.includes(opt)}
                onChange={() => toggleCheck(opt)}
                className="w-4 h-4 rounded text-light-primary dark:text-dark-primary focus:ring-light-primary dark:focus:ring-dark-primary"
              />
              <span className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface">{opt}</span>
            </label>
          ))}
          <input
            type="text"
            value={customInput}
            onChange={(e) => setCustomInput(e.target.value)}
            placeholder={card.customPlaceholder || (isUr ? 'یا کوئی خاص ہدایت لکھیں...' : 'Or type a custom instruction...')}
            className="min-h-[44px] rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline dark:border-dark-outline px-3.5 py-2 font-body text-body-md text-light-on-surface dark:text-dark-on-surface placeholder:text-light-outline dark:placeholder:text-dark-outline focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
          />
        </div>
        <footer className="flex gap-gutter-sm">
          <button
            type="button"
            disabled={disabled}
            onClick={() => {
              const parts = [...selectedChecks, customInput.trim()].filter(Boolean);
              const msg = parts.join('. ') || (isUr ? 'پارسل گیٹ پر چھوڑ دیں۔' : 'Leave parcel at the gate.');
              onResolve(isUr ? `رائیڈر کو ہدایت دی: ${msg}` : `Instructed rider: ${msg}`, msg);
            }}
            className="flex-1 min-h-[48px] px-4 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-lg hover:bg-light-primary-container dark:hover:bg-dark-primary-container dark:hover:text-dark-on-primary-container disabled:opacity-50"
          >
            {card.primaryActionLabel || (isUr ? 'رائیڈر کو بتائیں' : 'Tell rider')}
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() =>
              onResolve(
                isUr ? 'رائیڈر سے ڈیلیوری کا وقت تبدیل کرنے کو کہا' : 'Asked rider to reschedule delivery',
                isUr
                  ? 'براہِ کرم ڈیلیوری کل دوپہر کے لیے ری شیڈول کر دیں۔'
                  : 'Please reschedule the delivery for tomorrow afternoon.'
              )
            }
            className="min-h-[48px] px-4 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-label text-label-md hover:bg-light-surface-container dark:hover:bg-dark-surface-container disabled:opacity-50"
          >
            {card.secondaryActionLabel || (isUr ? 'وقت تبدیل کریں' : 'Reschedule')}
          </button>
        </footer>
      </article>
    );
  }

  // 4. Urdu RTL or Generic Binary Approval Card
  if (card.variant === 'approval') {
    return (
      <article
        dir={card.isUrduRtl ? 'rtl' : undefined}
        lang={card.isUrduRtl ? 'ur' : undefined}
        className={`rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border-2 border-warning dark:border-dark-tertiary p-gutter-lg flex flex-col gap-gutter-md ${
          card.isUrduRtl ? 'font-urdu' : ''
        }`}
      >
        <header className="flex flex-col gap-gutter-xs">
          <span className="inline-flex items-center gap-1 font-label text-label-sm text-on-warning-container dark:text-dark-on-tertiary-container bg-warning-container dark:bg-dark-tertiary-container px-2.5 py-1 rounded-full w-fit">
            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
              {card.badgeIcon || 'pause_circle'}
            </span>
            {card.badgeText}
          </span>
          <h3 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
            {card.title}
          </h3>
          {card.description && (
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {card.description}
            </p>
          )}
        </header>
        <footer className="flex gap-gutter-sm">
          <button
            type="button"
            disabled={disabled}
            onClick={() =>
              onResolve(
                isUr ? 'منظور کیا گیا: 3,200 روپے' : `Approved: ${card.title}`,
                isUr ? 'جی ہاں، 3,200 روپے منظور ہیں۔ کام شروع کریں۔' : 'Approved. Please proceed.'
              )
            }
            className="flex-1 min-h-[48px] px-4 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-label text-label-md hover:bg-light-primary-container dark:hover:bg-dark-primary-container dark:hover:text-dark-on-primary-container disabled:opacity-50"
          >
            {card.primaryActionLabel || (isUr ? 'منظور کریں' : 'Approve')}
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() =>
              onResolve(
                isUr ? 'کم قیمت کی درخواست کی گئی' : 'Requested lower estimate',
                isUr
                  ? 'کیا آپ 2,500 روپے تک کچھ کم قیمت کر سکتے ہیں؟'
                  : 'Could you offer a lower rate or alternative?'
              )
            }
            className="min-h-[48px] px-4 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface font-label text-label-md hover:bg-light-surface-container dark:hover:bg-dark-surface-container disabled:opacity-50"
          >
            {card.secondaryActionLabel || (isUr ? 'متبادل پیشکش' : 'Counter offer')}
          </button>
        </footer>
      </article>
    );
  }

  // 5. Default Single-Choice Slot & Fee Approval Card (Aga Khan Hospital)
  return (
    <article
      id="active-interaction-card"
      dir={card.isUrduRtl ? 'rtl' : undefined}
      lang={card.isUrduRtl ? 'ur' : undefined}
      className="rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border-2 border-warning dark:border-dark-tertiary p-gutter-lg flex flex-col gap-gutter-md"
    >
      <header className="flex items-start justify-between gap-gutter-sm">
        <div className="flex flex-col gap-gutter-xs">
          <span className="inline-flex items-center gap-1 font-label text-label-sm text-on-warning-container dark:text-dark-on-tertiary-container bg-warning-container dark:bg-dark-tertiary-container px-2.5 py-1 rounded-full w-fit">
            <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
              {card.badgeIcon || 'touch_app'}
            </span>
            {card.badgeText}
          </span>
          <h2 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">{card.title}</h2>
        </div>
      </header>

      {card.description && (
        <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant text-pretty">
          {card.description}
        </p>
      )}

      <div className="flex flex-col gap-gutter-sm">
        {(card.options ?? []).map((opt) => (
          <button
            key={opt.label}
            type="button"
            disabled={disabled}
            onClick={() =>
              onResolve(
                opt.summary,
                isUr ? `براہِ کرم ${opt.label} کنفرم کر دیں۔` : `Please confirm ${opt.label}.`
              )
            }
            className="min-h-[48px] w-full rounded-md bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-4 py-3 flex items-center justify-between text-start hover:border-light-primary dark:hover:border-dark-primary hover:bg-light-surface-container dark:hover:bg-dark-surface-container disabled:opacity-50 transition-colors"
          >
            <span className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
              {opt.label}
            </span>
            {opt.meta && (
              <span dir="ltr" className="font-mono text-mono-sm text-light-secondary dark:text-dark-secondary tabular-nums">
                {opt.meta}
              </span>
            )}
          </button>
        ))}
      </div>

      <footer className="flex items-center gap-gutter-sm">
        {card.secondaryActionLabel && (
          <button
            type="button"
            disabled={disabled}
            onClick={() =>
              onResolve(
                isUr ? 'جمعہ کی دوپہر کا وقت پوچھا گیا' : 'Asked for Friday afternoon instead',
                isUr ? 'کیا جمعہ کی دوپہر کا کوئی وقت مل سکتا ہے؟' : 'Could we check Friday afternoon instead?'
              )
            }
            className="flex-1 min-h-[48px] px-4 py-2.5 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md hover:bg-light-surface-container dark:hover:bg-dark-surface-container disabled:opacity-50"
          >
            {card.secondaryActionLabel}
          </button>
        )}
        <button
          type="button"
          disabled={disabled}
          onClick={() =>
            onResolve(
              isUr ? 'بکنگ مسترد کر دی گئی' : 'Declined booking',
              isUr ? 'شکریہ، فی الحال ہم یہ وقت بک نہیں کر رہے۔' : 'Thank you, we will decline this slot for now.'
            )
          }
          className="min-h-[48px] px-4 py-2.5 rounded-full bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container font-label text-label-md disabled:opacity-50"
        >
          {card.tertiaryActionLabel || (isUr ? 'مسترد کریں' : 'Decline')}
        </button>
      </footer>
    </article>
  );
}
