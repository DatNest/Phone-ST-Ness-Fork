// Normalize phone copies, never the underlying roleplay message. Keep regular
// spacing, tabs, paragraphs, ZWJ and ZWNJ (emoji/language shaping) unchanged.
const SPECIAL_SPACE = /[\u00a0\u1680\u2000-\u200b\u202f\u205f\u3000]/g;
const INVISIBLE_FORMAT = /[\u2060\ufeff]/g;

export function normalizePhoneSpaces(value) {
    return String(value ?? '').replace(SPECIAL_SPACE, ' ').replace(INVISIBLE_FORMAT, '');
}

// Unicode spacing between JSON tokens is invalid JSON. Fix those separators
// while preserving quoted URLs, paths and stable identifiers byte-for-byte.
const JSON_PART = /"(?:\\[\s\S]|[^"\\])*"|[\u00a0\u1680\u2000-\u200b\u202f\u205f\u3000\u2060\ufeff]/g;
const OPAQUE_KEY = /^(?:id|key|ak|handle|url|image|img|avatar|src|path|source|dedupe|marker|apiKey|token)$|(?:Id|Key|Url|URL|Path)$/;

export function parsePhoneJson(raw) {
    const text = String(raw ?? '').replace(JSON_PART, part => part.startsWith('"') ? part : ' ');
    return JSON.parse(text, (key, value) => typeof value === 'string' && !OPAQUE_KEY.test(key)
        ? normalizePhoneSpaces(value) : value);
}


// Append an editable formatting instruction to the prompt. The text itself
// lives in persistent JAILBREAK settings rather than being fixed in this module.
export function phoneTextPrompt(prompt, enabled=false, ruleText='') {
    const text=String(prompt??'').trim();
    const rule=String(ruleText??'').trim();
    if(!enabled || !rule)return text;
    return text+'\n\n'+rule+'\nKeep JSON syntax, keys, canonical names, identifiers, URLs, paths, numbers, delimiters and machine-readable formats valid and unchanged.';
}

// Normalize complete JSON with the existing schema-aware parser. Preserve
// opaque fields. Partial/wrapped JSON is handled by the tolerant app parsers.
export function normalizePhoneModelResult(raw, enabled=false) {
    const text=String(raw??'');
    if(!enabled)return text;
    const candidate=text.trim().replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,'').trim();
    if(/^[\[{]/.test(candidate)){
        try{return JSON.stringify(parsePhoneJson(candidate));}
        catch{if(/^[{]|^\[\s*(?:[{\x22\d]|true|false|null)/.test(candidate))return text;}
    }
    if(/[{\[]\s*["{]/.test(candidate))return text;
    return normalizePhoneSpaces(text);
}

// Also cover content saved before normalization was introduced. Only text nodes
// are changed: app state, message tags, attributes and input drafts stay intact.
export function normalizePhoneTextNodes(root) {
    if (!root) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (node.parentElement?.closest('script,style,textarea,input,[contenteditable="true"]')) continue;
        const text = normalizePhoneSpaces(node.nodeValue);
        if (text !== node.nodeValue) node.nodeValue = text;
    }
}
