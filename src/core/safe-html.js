// For text and quoted HTML attributes only. Never interpolate markup into scripts or styles.
const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => entities[ch]);

// The browser decodes HTML entities before view-bindings splits statements and arguments.
// Keep delimiters inside a single-quoted binding argument inert until decodeToken.
export const escapeActionArg = (value) => escapeHtml(String(value ?? '').replace(
    /['\\\r\n\u2028\u2029]/g,
    (ch) => '\\u' + ch.charCodeAt(0).toString(16).padStart(4, '0')
));

export const openWebUrl = (value) => {
    if (typeof value !== 'string' || !/^https?:\/\//i.test(value.trim())) return;
    let url;
    try {
        url = new URL(value);
    } catch {
        return;
    }
    if (url.protocol === 'https:' || url.protocol === 'http:') {
        window.open(url.href, '_blank', 'noopener,noreferrer');
    }
};
