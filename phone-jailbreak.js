// Safe user-configurable transformations for generated phone text.
const PROTECTED = /(\x60{3}[\s\S]*?\x60{3}|\x60[^\x60\n]*\x60|<[^>]*>|&(?:#\d+|#x[\da-f]+|[a-z][a-z0-9]+);|\{\{[\s\S]*?\}\}|https?:\/\/[^\s<>"']+|\b[A-Z0-9_-]{24,}\b|%(?:[A-Z0-9_]+)%|"(?:\\.|[^"\\])*"|[{}\[\]():,*_~!|>#])/gi;
const OPAQUE_KEY = /^(?:id|key|ak|handle|url|image|img|avatar|src|path|source|dedupe|marker|apiKey|token|type|role|status|kind|app|action|method|format|version|aspectRatio|aspect_ratio|imageSize|image_size|quality|preset|style|model|mimeType|contentType|timestamp|date|time|count|limit|width|height|seed|strength|sampler|steps)$|(?:id|key|url|path|at)$/i;

function replaceReadable(value, rules) {
    const active = (Array.isArray(rules) ? rules : []).filter(rule =>
        rule && rule.enabled !== false && String(rule.find ?? '') !== '');
    if (!active.length) return String(value ?? '');
    return String(value ?? '').split(PROTECTED).map((part, index) => {
        if (index % 2) return part;
        let result = part;
        for (const rule of active) {
            try {
                const find = String(rule.find ?? '');
                const replacement = String(rule.replace ?? '');
                result = rule.mode === 'regex'
                    ? result.replace(new RegExp(find, 'g'), replacement)
                    : result.split(find).join(replacement);
            } catch (_) { /* Ignore an invalid regex until the user fixes it. */ }
        }
        return result;
    }).join('');
}

function mapStructured(value, rules, key = '') {
    if (typeof value === 'string') return OPAQUE_KEY.test(key) ? value : replaceReadable(value, rules);
    if (Array.isArray(value)) return value.map(item => mapStructured(item, rules));
    if (value && typeof value === 'object') {
        return Object.fromEntries(Object.entries(value).map(([name, child]) =>
            [name, mapStructured(child, rules, name)]));
    }
    return value;
}

export function applyPhoneTextRules(value, rules = [], structured = true) {
    const source = String(value ?? '');
    if (structured) {
        const candidate = source.trim();
        if (/^[\[{]/.test(candidate)) {
            try { return JSON.stringify(mapStructured(JSON.parse(candidate), rules)); }
            catch (_) { return source; }
        }
    }
    return replaceReadable(source, rules);
}

export function buildPhoneJailbreakPrompt(prompt, enabled, jailbreakText) {
    const source = String(prompt ?? '').trim();
    const extra = enabled ? String(jailbreakText ?? '').trim() : '';
    return extra ? source + '\n\n' + extra : source;
}
