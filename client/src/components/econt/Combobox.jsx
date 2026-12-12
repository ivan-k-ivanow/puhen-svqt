import { useRef, useState } from 'react';

function normalize(text) {
    return String(text ?? '').trim().toLowerCase();
}

// Поле с падащ списък за избор (град, офис). Пишете – списъкът се стеснява;
// стрелки, Enter и Escape работят от клавиатурата.
export default function Combobox({
    id,
    value,
    onSelect,
    loadItems,
    itemLabel,
    renderItem,
    itemKey,
    placeholder,
    minChars = 0,
    delay = 0,
    disabled = false,
    inputClassName = '',
    invalid = false,
    describedBy,
    emptyText = 'Няма резултати.',
    shortText = '',
}) {
    const [text, setText] = useState(value ? itemLabel(value) : '');
    const [open, setOpen] = useState(false);
    const [items, setItems] = useState([]);
    const [active, setActive] = useState(-1);
    const [status, setStatus] = useState('idle');

    const timer = useRef(null);
    const ticket = useRef(0);

    const listId = `${id}-list`;
    const isShort = normalize(text).length < minChars;

    const search = (query) => {
        clearTimeout(timer.current);
        const current = ++ticket.current;

        if (normalize(query).length < minChars) {
            setItems([]);
            setActive(-1);
            setStatus('idle');
            return;
        }

        setStatus('loading');

        timer.current = setTimeout(async () => {
            try {
                const result = await loadItems(query.trim());

                if (current === ticket.current) {
                    setItems(result);
                    setActive(result.length > 0 ? 0 : -1);
                    setStatus('idle');
                }
            } catch {
                if (current === ticket.current) {
                    setItems([]);
                    setActive(-1);
                    setStatus('error');
                }
            }
        }, delay);
    };

    const choose = (item) => {
        clearTimeout(timer.current);
        ticket.current += 1;
        onSelect(item);
        setText(itemLabel(item));
        setOpen(false);
        setStatus('idle');
    };

    const handleChange = (event) => {
        const next = event.target.value;
        setText(next);
        setOpen(true);

        if (value) {
            onSelect(null);
        }

        search(next);
    };

    const handleFocus = () => {
        // Офисите се показват веднага; градовете – след първите букви.
        if (minChars === 0) {
            setOpen(true);
            search(value ? '' : text);
        } else if (!value && text) {
            setOpen(true);
            search(text);
        }
    };

    const handleBlur = () => {
        setOpen(false);

        // Написано е точното име, но не е избрано от списъка – избираме го.
        if (!value) {
            const exact = items.find(item => normalize(itemLabel(item)) === normalize(text));

            if (exact) {
                choose(exact);
            }
        } else if (text !== itemLabel(value)) {
            setText(itemLabel(value));
        }
    };

    const handleKeyDown = (event) => {
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();

            if (!open) {
                setOpen(true);
                search(value ? '' : text);
                return;
            }

            if (items.length > 0) {
                const step = event.key === 'ArrowDown' ? 1 : -1;
                setActive(previous => (previous + step + items.length) % items.length);
            }
        } else if (event.key === 'Enter') {
            if (open && items[active]) {
                event.preventDefault();
                choose(items[active]);
            }
        } else if (event.key === 'Escape' && open) {
            event.preventDefault();
            setOpen(false);
        }
    };

    const showList = open && !disabled && (status !== 'idle' || items.length > 0 || !isShort || shortText);

    return (
        <div className="ec-combo">
            <input
                id={id}
                className={inputClassName}
                type="text"
                role="combobox"
                autoComplete="off"
                aria-autocomplete="list"
                aria-expanded={Boolean(showList)}
                aria-controls={listId}
                aria-activedescendant={showList && items[active] ? `${id}-opt-${active}` : undefined}
                aria-invalid={invalid || undefined}
                aria-describedby={describedBy}
                placeholder={placeholder}
                disabled={disabled}
                value={text}
                onChange={handleChange}
                onFocus={handleFocus}
                onBlur={handleBlur}
                onKeyDown={handleKeyDown}
            />

            {showList && (
                <ul
                    id={listId}
                    className="ec-combo-list"
                    role="listbox"
                    onMouseDown={event => event.preventDefault()}
                >
                    {status === 'loading' && items.length === 0 && <li className="ec-combo-note">Търсене…</li>}
                    {status === 'error' && <li className="ec-combo-note">Списъкът на Еконт не се зареди. Опитайте пак.</li>}
                    {status === 'idle' && isShort && shortText && items.length === 0 && <li className="ec-combo-note">{shortText}</li>}
                    {status === 'idle' && !isShort && items.length === 0 && <li className="ec-combo-note">{emptyText}</li>}

                    {items.map((item, index) => (
                        <li
                            key={itemKey(item)}
                            id={`${id}-opt-${index}`}
                            className={`ec-combo-option ${index === active ? 'is-active' : ''}`}
                            role="option"
                            aria-selected={index === active}
                            onMouseEnter={() => setActive(index)}
                            onClick={() => choose(item)}
                        >
                            {renderItem(item)}
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}
