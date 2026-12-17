// engine-events.js — внешний экран телефона (TavernOS HUD и другие).
//
// Телефон может работать «движком без экрана»: всё, что он генерирует и
// хранит, остаётся здесь, а показывает это другое расширение. Внешний экран
// сам подключается через window.glassPhoneEngine.attachScreen(). Пока он не
// подключился, настройка externalScreen ни на что не влияет: телефон без
// экрана вообще остаться не может.

// Без импортов из state.js: модуль проверяется тестами без Таверны.
// Настройки подаёт index.js через useEngineSettings().
let readSettings = () => ({});
export function useEngineSettings(getter) { if (typeof getter === 'function') readSettings = getter; }

const listeners = new Map();
let screen = null; // { id, name } подключённого экрана

export function attachExternalScreen(info = {}) {
    const id = String(info.id || 'screen').slice(0, 64);
    screen = { id, name: String(info.name || id).slice(0, 80) };
    emitPhoneEvent('screen', { attached: true, screen: { ...screen } });
    return { ...screen };
}

export function detachExternalScreen(id) {
    if (!screen || (id && screen.id !== id)) return;
    screen = null;
    emitPhoneEvent('screen', { attached: false, screen: null });
}

export const externalScreenInfo = () => (screen ? { ...screen } : null);

// Свой экран телефона спрятан: внешний экран подключён и игрок это выбрал
export function externalScreenActive() {
    const s = readSettings() || {};
    return !!screen && s.externalScreen === true && s.isEnabled !== false;
}

export function onPhoneEvent(type, fn) {
    if (typeof fn !== 'function') return () => {};
    const key = String(type || '*');
    if (!listeners.has(key)) listeners.set(key, new Set());
    listeners.get(key).add(fn);
    return () => listeners.get(key)?.delete(fn);
}

// Подписчик с ошибкой не должен ломать телефон и других подписчиков
export function emitPhoneEvent(type, detail = {}) {
    const event = { type, ...detail };
    for (const key of [type, '*']) {
        for (const fn of [...(listeners.get(key) || [])]) {
            try { fn(event); } catch (error) { console.warn('[GlassPhone] engine listener:', error); }
        }
    }
    try { document.dispatchEvent(new CustomEvent(`glassphone:${type}`, { detail: event })); } catch (_) { /* нет DOM в тестах */ }
}

// Изменения данных: склеиваем пачку событий одного хода в одно «changed»
let pendingKinds = new Set();
let changeTimer = null;
export function phoneChanged(kind = 'data') {
    pendingKinds.add(kind);
    if (changeTimer) return;
    changeTimer = setTimeout(() => {
        changeTimer = null;
        const kinds = [...pendingKinds];
        pendingKinds = new Set();
        emitPhoneEvent('changed', { kinds });
    }, 0);
}
