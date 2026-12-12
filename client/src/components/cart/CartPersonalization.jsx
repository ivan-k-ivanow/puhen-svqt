import { useEffect, useMemo } from 'react';
import './CartPersonalization.css';

function formatDate(value) {
    const [year, month, day] = String(value).split('-');
    return day && month && year ? `${day}.${month}.${year}` : value;
}

function PhotoPreview({ file, name }) {
    const url = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);

    useEffect(() => () => {
        if (url) URL.revokeObjectURL(url);
    }, [url]);

    if (!url) {
        return <span className="cp-photo cp-photo--missing" title={name}>?</span>;
    }

    return <img className="cp-photo" src={url} alt={name} title={name} />;
}

// Попълнената персонализация на продукт от количката: текстове и снимки.
export default function CartPersonalization({ item, photos, compact = false }) {
    if (item.personalization.length === 0) {
        return null;
    }

    return (
        <dl className={`cp-list ${compact ? 'cp-list--compact' : ''}`}>
            {item.personalization.map(entry => (
                <div className="cp-row" key={entry.fieldId}>
                    <dt>{entry.label}</dt>
                    <dd>
                        {entry.type === 'PHOTO' ? (
                            <span className="cp-photos">
                                {entry.photos.map(photo => (
                                    <PhotoPreview key={photo.id} file={photos.get(photo.id)} name={photo.name} />
                                ))}
                            </span>
                        ) : entry.type === 'DATE' ? (
                            formatDate(entry.value)
                        ) : (
                            entry.value
                        )}
                    </dd>
                </div>
            ))}
        </dl>
    );
}
