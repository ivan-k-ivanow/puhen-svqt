import Combobox from './Combobox';
import { getOffices, searchCities } from '../../services/econt';
import './EcontDelivery.css';

const TYPES = [
    { value: 'OFFICE', label: 'До офис на Еконт' },
    { value: 'ADDRESS', label: 'До адрес' },
];

// Полетата за доставка с Еконт – град и офис от списъците на Еконт или адрес.
// classes – класовете на формата, в която са (сайт или админ).
export default function EcontDeliveryFields({ idPrefix, value, onChange, errors = {}, classes }) {
    const fieldId = (name) => `${idPrefix}-${name}`;
    const describedBy = (name) => (errors[name] ? `${fieldId(name)}-error` : undefined);

    const field = (name, label, control, { optional = false, className = '' } = {}) => (
        <div className={`${classes.field} ${className}`}>
            <label htmlFor={fieldId(name)} className={classes.label}>
                {label}
                {optional && <span className={classes.optional}>по желание</span>}
            </label>
            {control}
            {errors[name] && <p id={`${fieldId(name)}-error`} className={classes.error}>{errors[name]}</p>}
        </div>
    );

    const textInput = (name, props = {}) => (
        <input
            id={fieldId(name)}
            className={classes.input}
            type="text"
            value={value[name]}
            aria-invalid={errors[name] ? true : undefined}
            aria-describedby={describedBy(name)}
            onChange={event => onChange({ [name]: event.target.value })}
            {...props}
        />
    );

    const isOffice = value.type === 'OFFICE';

    return (
        <div className="ec-delivery">
            <div className="ec-types" role="radiogroup" aria-label="Начин на доставка">
                {TYPES.map(type => (
                    <label key={type.value} className={`ec-type ${value.type === type.value ? 'is-on' : ''}`}>
                        <input
                            type="radio"
                            name={`${idPrefix}-type`}
                            value={type.value}
                            checked={value.type === type.value}
                            onChange={() => onChange({ type: type.value })}
                        />
                        <span>{type.label}</span>
                    </label>
                ))}
            </div>

            <div className={classes.row}>
                {field('city', 'Град', (
                    <Combobox
                        // Нов списък, когато се смени начинът на доставка (до офис – само градове с офис).
                        key={value.type}
                        id={fieldId('city')}
                        value={value.city}
                        onSelect={city => onChange({ city, office: null })}
                        loadItems={query => searchCities(query, { withOffices: isOffice })}
                        itemLabel={city => city.name}
                        itemKey={city => city.id}
                        renderItem={city => (
                            <>
                                <span className="ec-option-main">{city.name}</span>
                                <span className="ec-option-sub">
                                    {[city.regionName && `обл. ${city.regionName}`, city.postCode].filter(Boolean).join(' · ')}
                                </span>
                            </>
                        )}
                        placeholder="Започнете да пишете, напр. Пловдив"
                        minChars={2}
                        delay={200}
                        inputClassName={classes.input}
                        invalid={Boolean(errors.city)}
                        describedBy={describedBy('city')}
                        emptyText={isOffice ? 'Няма такъв град с офис на Еконт.' : 'Няма такъв град.'}
                        shortText="Напишете поне 2 букви."
                    />
                ))}

                {isOffice ? (
                    field('office', 'Офис на Еконт', (
                        <Combobox
                            key={value.city?.id ?? 'none'}
                            id={fieldId('office')}
                            value={value.office}
                            onSelect={office => onChange({ office })}
                            loadItems={async query => {
                                const offices = await getOffices(value.city.id);
                                const needle = query.toLowerCase();

                                return needle
                                    ? offices.filter(office => `${office.name} ${office.address} ${office.code}`.toLowerCase().includes(needle))
                                    : offices;
                            }}
                            itemLabel={office => office.name}
                            itemKey={office => office.code}
                            renderItem={office => (
                                <>
                                    <span className="ec-option-main">{office.name}</span>
                                    {office.address && <span className="ec-option-sub">{office.address}</span>}
                                </>
                            )}
                            placeholder={value.city ? 'Изберете или потърсете офис' : 'Първо изберете град'}
                            disabled={!value.city}
                            inputClassName={classes.input}
                            invalid={Boolean(errors.office)}
                            describedBy={describedBy('office')}
                            emptyText="Няма такъв офис в този град."
                        />
                    ))
                ) : (
                    field('quarter', 'Квартал', textInput('quarter', { maxLength: 100, placeholder: 'напр. Център' }), { optional: true })
                )}
            </div>

            {!isOffice && (
                <>
                    <div className={`${classes.row} ec-street-row`}>
                        {field('street', 'Улица', textInput('street', { maxLength: 150, placeholder: 'напр. ул. Гладстон', autoComplete: 'address-line1' }))}
                        {field('num', 'Номер', textInput('num', { maxLength: 20, placeholder: '26' }), { className: 'ec-num' })}
                    </div>
                    {field('other', 'Блок, вход, етаж, апартамент', textInput('other', { maxLength: 150, placeholder: 'напр. бл. 2, вх. А, ет. 3, ап. 7' }), { optional: true })}
                </>
            )}
        </div>
    );
}
