// Доставка с Еконт – до офис или до адрес. Общо за чекаута и за прозореца в админа.

export function emptyDelivery(type = 'OFFICE') {
    return { type, city: null, office: null, quarter: '', street: '', num: '', other: '' };
}

// От записаната в поръчката доставка (deliveryDetails) към стойност за полетата.
export function deliveryFromDetails(details) {
    if (!details?.city) {
        return emptyDelivery();
    }

    return {
        ...emptyDelivery(details.type),
        city: details.city,
        office: details.office ?? null,
        quarter: details.address?.quarter ?? '',
        street: details.address?.street ?? '',
        num: details.address?.num ?? '',
        other: details.address?.other ?? '',
    };
}

export function validateDelivery(delivery) {
    const errors = {};

    if (!delivery.city) {
        errors.city = 'Изберете град от списъка.';
    }

    if (delivery.type === 'OFFICE') {
        if (delivery.city && !delivery.office) {
            errors.office = 'Изберете офис на Еконт от списъка.';
        }
    } else {
        if (delivery.street.trim().length < 2) {
            errors.street = 'Въведете улица.';
        }

        if (!delivery.num.trim()) {
            errors.num = 'Въведете номер.';
        }
    }

    return errors;
}

// Какво праща формата към сървъра – само номерата от Еконт и адреса.
export function deliveryPayload(delivery) {
    if (delivery.type === 'OFFICE') {
        return { type: 'OFFICE', cityId: delivery.city?.id, officeCode: delivery.office?.code };
    }

    return {
        type: 'ADDRESS',
        cityId: delivery.city?.id,
        quarter: delivery.quarter.trim(),
        street: delivery.street.trim(),
        num: delivery.num.trim(),
        other: delivery.other.trim(),
    };
}

export const DELIVERY_FIELDS = ['city', 'office', 'street', 'num'];
