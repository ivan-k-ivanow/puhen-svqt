import { useEffect, useRef, useState } from 'react';
import {
    MONTHS,
    PRESETS,
    WEEKDAYS_SHORT,
    capitalize,
    makeKey,
    parseKey,
    presetRange,
    rangeText,
    weekday,
} from '../../../utils/dates';

// Колко години назад може да се върви в календара.
const YEARS_BACK = 2;

function monthIndex(key) {
    const { year, month } = parseKey(key);
    return year * 12 + month;
}

function CalendarIcon() {
    return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="3" y="5" width="18" height="16" rx="2" />
            <path d="M3 10h18M8 3v4M16 3v4" />
        </svg>
    );
}

function Arrow({ dir }) {
    return (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d={dir === 'left' ? 'M15 6l-6 6 6 6' : 'M9 6l6 6-6 6'} />
        </svg>
    );
}

// Един месец от календара (седмицата започва от понеделник).
function Month({ index, today, draft, onPick }) {
    const year = Math.floor(index / 12);
    const month = index % 12;
    const first = makeKey(year, month, 1);
    const lead = (weekday(first) + 6) % 7;
    const daysIn = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();

    return (
        <div className="dp-month">
            <div className="dp-title">{capitalize(MONTHS[month])} {year}</div>
            <div className="dp-grid">
                {WEEKDAYS_SHORT.map(day => <span key={day} className="dp-wd" aria-hidden="true">{day}</span>)}
                {Array.from({ length: lead }, (_, i) => <span key={`b${i}`} aria-hidden="true" />)}
                {Array.from({ length: daysIn }, (_, i) => {
                    const key = makeKey(year, month, i + 1);
                    const disabled = key > today;
                    const isEnd = key === draft.from || key === draft.to;
                    const inside = draft.from && draft.to && key > draft.from && key < draft.to;
                    const className = [
                        'dp-day',
                        disabled && 'is-disabled',
                        isEnd && 'is-end',
                        inside && 'is-in',
                        key === today && 'is-today',
                    ].filter(Boolean).join(' ');

                    return (
                        <button
                            key={key}
                            type="button"
                            className={className}
                            disabled={disabled}
                            aria-pressed={Boolean(isEnd || inside)}
                            aria-label={`${i + 1} ${MONTHS[month]} ${year}`}
                            onClick={() => onPick(key)}
                        >
                            {i + 1}
                        </button>
                    );
                })}
            </div>
        </div>
    );
}

// Избор на период: бърз избор вляво, календар с два месеца (един на телефон) и „Приложи“.
export default function DateRangePicker({ value, today, onChange }) {
    const [open, setOpen] = useState(false);
    const [draft, setDraft] = useState(value);
    const [view, setView] = useState(() => monthIndex(value.to));
    const wrapRef = useRef(null);
    const buttonRef = useRef(null);

    const minView = (parseKey(today).year - YEARS_BACK) * 12;
    const maxView = monthIndex(today);

    const close = (returnFocus = true) => {
        setOpen(false);
        if (returnFocus) buttonRef.current?.focus();
    };

    // Затваряме при клик извън прозореца или Escape.
    useEffect(() => {
        if (!open) return;

        const onDown = event => {
            if (!wrapRef.current?.contains(event.target)) setOpen(false);
        };
        const onKey = event => {
            if (event.key === 'Escape') {
                setOpen(false);
                buttonRef.current?.focus();
            }
        };

        document.addEventListener('mousedown', onDown);
        document.addEventListener('keydown', onKey);

        return () => {
            document.removeEventListener('mousedown', onDown);
            document.removeEventListener('keydown', onKey);
        };
    }, [open]);

    const toggle = () => {
        if (open) return close(false);

        setDraft(value);
        setView(Math.max(minView, Math.min(maxView, monthIndex(value.to))));
        setOpen(true);
    };

    const pickPreset = key => {
        const range = presetRange(key, today);
        setDraft({ preset: key, ...range });
        setView(monthIndex(range.to));
    };

    const pickDay = key => {
        // Първото докосване е началото, второто – краят.
        if (!draft.from || draft.to || draft.preset !== 'custom') {
            return setDraft({ preset: 'custom', from: key, to: null });
        }
        if (key < draft.from) return setDraft({ preset: 'custom', from: key, to: draft.from });

        return setDraft({ preset: 'custom', from: draft.from, to: key });
    };

    const apply = () => {
        if (draft.from) {
            onChange({ preset: draft.preset, from: draft.from, to: draft.to ?? draft.from });
        }
        close();
    };

    const preset = PRESETS.find(item => item.key === value.preset);
    const draftText = !draft.from
        ? 'Изберете начало'
        : draft.to
            ? rangeText(draft.from, draft.to)
            : `${rangeText(draft.from, draft.from)} – изберете край`;

    return (
        <div className="dp" ref={wrapRef}>
            <button
                type="button"
                ref={buttonRef}
                className="dp-btn"
                aria-haspopup="dialog"
                aria-expanded={open}
                onClick={toggle}
            >
                <CalendarIcon />
                <span className="dp-name">{preset ? preset.label : 'Избран период'}</span>
                <span className="dp-range">{rangeText(value.from, value.to)}</span>
                <svg className="dp-chevron" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
            </button>

            {open && (
                <div className="dp-pop" role="dialog" aria-label="Избор на период">
                    <div className="dp-presets" role="group" aria-label="Бърз избор">
                        {PRESETS.map(item => (
                            <button
                                key={item.key}
                                type="button"
                                className={`dp-pre ${draft.preset === item.key ? 'is-on' : ''}`}
                                aria-pressed={draft.preset === item.key}
                                onClick={() => pickPreset(item.key)}
                            >
                                {item.label}
                            </button>
                        ))}
                    </div>

                    <div className="dp-cal">
                        <div className="dp-nav">
                            <button type="button" className="dp-arrow" aria-label="Предишен месец" disabled={view <= minView} onClick={() => setView(view - 1)}>
                                <Arrow dir="left" />
                            </button>
                            <button type="button" className="dp-arrow" aria-label="Следващ месец" disabled={view >= maxView} onClick={() => setView(view + 1)}>
                                <Arrow dir="right" />
                            </button>
                        </div>

                        {/* На телефон се вижда само десният (текущият) месец. */}
                        <div className="dp-months">
                            <Month index={view - 1} today={today} draft={draft} onPick={pickDay} />
                            <Month index={view} today={today} draft={draft} onPick={pickDay} />
                        </div>

                        <div className="dp-foot">
                            <span aria-live="polite">{draftText}</span>
                            <span className="dp-actions">
                                <button type="button" className="dp-btn2 dp-btn2--light" onClick={() => close()}>Отказ</button>
                                <button type="button" className="dp-btn2" onClick={apply} disabled={!draft.from}>Приложи</button>
                            </span>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
