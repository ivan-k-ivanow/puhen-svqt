import { useRef, useState } from 'react';
import './FilterBar.css';

function SearchIcon() {
    return (
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="M20 20l-3.5-3.5" />
        </svg>
    );
}

function ChevronIcon() {
    return (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M6 9l6 6 6-6" />
        </svg>
    );
}

function SlidersIcon() {
    return (
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12" />
            <circle cx="16" cy="6" r="2" />
            <circle cx="10" cy="12" r="2" />
            <circle cx="18" cy="18" r="2" />
        </svg>
    );
}

function CloseIcon() {
    return (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
        </svg>
    );
}

function SelectField({ id, label, value, options, onChange, isSet, className = '' }) {
    return (
        <div className={`af-field ${className}`}>
            <label className="af-label" htmlFor={id}>{label}</label>
            <span className="af-select">
                <select
                    id={id}
                    className={`orders-input ${isSet ? 'is-set' : ''}`}
                    value={value}
                    onChange={event => onChange(event.target.value)}
                >
                    {options.map(option => (
                        <option key={option.value} value={option.value}>{option.label}</option>
                    ))}
                </select>
                <ChevronIcon />
            </span>
        </div>
    );
}

/*
 * Табове, търсене, филтри и подреждане – еднакви за поръчките и продуктите.
 * На компютър всичко е на един ред. На телефон табовете се превъртат настрани,
 * а филтрите и подреждането се показват с бутона „Филтри“.
 *
 * filters: [{ key, label, value, options: [{ value, label }], onChange }] – празно = без филтър
 * sort:    { label, value, defaultValue, options, onChange }
 */
export default function FilterBar({
    idPrefix,
    label,
    tabs = [],
    tab,
    onTabChange,
    tabsLabel,
    search,
    onSearchChange,
    searchPlaceholder,
    filters,
    sort,
    resultText,
    showText,
}) {
    const [isOpen, setIsOpen] = useState(false);
    const toggleRef = useRef(null);
    const panelId = `${idPrefix}-filters`;

    const optionLabel = (options, value) => options.find(option => option.value === value)?.label ?? value;

    // Избраните филтри (и подреждането, ако не е по подразбиране) – за етикетите на телефон.
    const chips = [
        ...filters
            .filter(filter => filter.value)
            .map(filter => ({
                key: filter.key,
                label: optionLabel(filter.options, filter.value),
                clear: () => filter.onChange(''),
            })),
        ...(sort.value !== sort.defaultValue
            ? [{ key: 'sort', label: optionLabel(sort.options, sort.value), clear: () => sort.onChange(sort.defaultValue) }]
            : []),
    ];

    const hasFilters = filters.some(filter => filter.value);

    const clearFilters = () => {
        filters.forEach(filter => filter.onChange(''));
        onSearchChange('');
    };

    const clearPanel = () => {
        filters.forEach(filter => filter.onChange(''));
        sort.onChange(sort.defaultValue);
    };

    const closePanel = () => {
        setIsOpen(false);
        toggleRef.current?.focus();
    };

    return (
        <div className="af">
            {tabs.length > 0 && (
                <div className="af-tabs" role="group" aria-label={tabsLabel}>
                    {tabs.map(item => (
                        <button
                            type="button"
                            key={item.value}
                            className={`af-tab ${tab === item.value ? 'is-on' : ''}`}
                            aria-pressed={tab === item.value}
                            onClick={() => onTabChange(item.value)}
                        >
                            <span>{item.label}</span>
                            <span className="af-tab-count">{item.count}</span>
                        </button>
                    ))}
                </div>
            )}

            <div className="af-bar" role="search" aria-label={label} style={{ '--af-cols': filters.length + 1 }}>
                <div className="af-field af-field--search">
                    <label className="af-label" htmlFor={`${idPrefix}-search`}>Търсене</label>
                    <span className="af-search">
                        <SearchIcon />
                        <input
                            id={`${idPrefix}-search`}
                            type="search"
                            className="orders-input"
                            placeholder={searchPlaceholder}
                            value={search}
                            onChange={event => onSearchChange(event.target.value)}
                        />
                    </span>
                </div>

                <button
                    ref={toggleRef}
                    type="button"
                    className={`af-toggle ${isOpen ? 'is-on' : ''}`}
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    onClick={() => setIsOpen(previous => !previous)}
                >
                    <SlidersIcon />
                    Филтри
                    {chips.length > 0 && (
                        <span className="af-badge" aria-label={`${chips.length} избрани`}>{chips.length}</span>
                    )}
                </button>

                <div id={panelId} className={`af-more ${isOpen ? 'is-open' : ''}`}>
                    {filters.map(filter => (
                        <SelectField
                            key={filter.key}
                            id={`${idPrefix}-${filter.key}`}
                            label={filter.label}
                            value={filter.value}
                            options={filter.options}
                            onChange={filter.onChange}
                            isSet={Boolean(filter.value)}
                        />
                    ))}

                    <SelectField
                        id={`${idPrefix}-sort`}
                        label={sort.label}
                        value={sort.value}
                        options={sort.options}
                        onChange={sort.onChange}
                        isSet={false}
                        className="af-field--sort"
                    />

                    <div className="af-more-foot">
                        <button type="button" className="af-link" onClick={clearPanel}>Изчисти</button>
                        <button type="button" className="af-done" onClick={closePanel}>{showText}</button>
                    </div>
                </div>
            </div>

            {!isOpen && chips.length > 0 && (
                <div className="af-chips">
                    {chips.map(chip => (
                        <button type="button" key={chip.key} className="af-chip" aria-label={`Махни „${chip.label}“`} onClick={chip.clear}>
                            {chip.label}
                            <CloseIcon />
                        </button>
                    ))}
                    <button type="button" className="af-link" onClick={clearPanel}>Изчисти</button>
                </div>
            )}

            {resultText && (
                <div className="af-result" aria-live="polite">
                    <span>{resultText}</span>
                    {(hasFilters || search.trim()) && (
                        <button type="button" className="af-link" onClick={clearFilters}>Изчисти филтрите</button>
                    )}
                </div>
            )}
        </div>
    );
}
