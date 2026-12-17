// engine-api.js — стабильное API телефона для внешнего экрана (window.glassPhoneEngine).
//
// apiVersion растёт только при несовместимых изменениях. Новые методы и поля
// добавляются без смены версии: экран проверяет, что метод есть.
//
// События (engine.on(type, fn) или document 'glassphone:<type>'):
//   changed { kinds }          — данные телефона изменились, пора перерисовать
//   typing  { key }            — контакт «печатает» (key = null — перестал)
//   notify  { id, text, icon, threadKey, action } — уведомление вместо своего тоста
//   open    { threadKey, screen, app } — игрок открыл телефон (кнопка, меню, тост)
//   screen  { attached, screen } — внешний экран подключился или отключился
//   home    { screen }         — в окне (mountScreen) нажали «домой» или «закрыть»:
//                                хозяин окна убирает его (unmountScreen)

import { getSettings, getThreadList, getThread, getTotalUnread, markRead, GP_VERSION } from './state.js';
import { saveSettingsDebounced } from '../../../../script.js';
import { onPhoneEvent, emitPhoneEvent, phoneChanged, attachExternalScreen, detachExternalScreen, externalScreenInfo, externalScreenActive } from './engine-events.js';
import { sendSmsFromEngine, smsSendingKey, openPhone, closePhone, isPhoneOpen, runNoticeAction, mountPhoneScreen, unmountPhoneScreen, isPhoneMounted, mountedPhoneScreen } from './ui.js';
import { PHONE_APPS, phoneAppId, phoneAppInstalled } from './phone-apps.js';
import { lang } from './i18n.js';

export const ENGINE_API_VERSION = 1;

const chatPhoneMeta = () => {
    try { return SillyTavern.getContext()?.chatMetadata?.glassphone || null; } catch (_) { return null; }
};

function setExternalScreen(on) {
    const s = getSettings();
    const value = on === true;
    if (s.externalScreen === value) return value;
    s.externalScreen = value;
    saveSettingsDebounced();
    if (value && externalScreenActive() && isPhoneOpen()) closePhone();
    emitPhoneEvent('screen', { attached: !!externalScreenInfo(), screen: externalScreenInfo() });
    return value;
}

export function createEngineApi() {
    return Object.freeze({
        apiVersion: ENGINE_API_VERSION,
        version: GP_VERSION,
        enabled: () => getSettings().isEnabled !== false,

        // Экран
        attachScreen: info => attachExternalScreen(info),
        detachScreen: id => detachExternalScreen(id),
        screen: () => externalScreenInfo(),
        externalScreen: () => getSettings().externalScreen === true,
        setExternalScreen,
        externalScreenActive: () => externalScreenActive(),
        // Свой экран телефона — для приложений, которых во внешнем экране ещё нет
        openOwnScreen: (threadKey = null) => openPhone(threadKey, { own: true }),

        // Переписки. Объекты — живые данные телефона: только читать
        threads: () => getThreadList(),
        thread: key => getThread(key),
        unread: () => getTotalUnread(),
        // Событие — только если правда было непрочитанное: экран зовёт markRead
        // и при каждой перерисовке открытой переписки, иначе вышел бы круг.
        markRead: key => {
            const before = getThread(key)?.unread || 0;
            markRead(key);
            if (before > 0) phoneChanged('read');
        },
        sendSms: (key, text, options = {}) => sendSmsFromEngine(key, text, options),
        sendingKey: () => smsSendingKey(),

        // Банк как есть в данных чата. Не создаёт банк, если его ещё нет
        bank: () => {
            const bank = chatPhoneMeta()?.bank;
            return bank && typeof bank === 'object' ? bank : null;
        },

        // Приложения телефона: установленные, в порядке телефона. iconClass —
        // готовые классы Font Awesome, как в App Store; color — фон значка.
        apps: () => {
            const s = getSettings(), en = lang() === 'en';
            return PHONE_APPS.filter(app => phoneAppInstalled(s, app.id)).map(app => ({
                id: app.id, name: en ? app.en : app.name, icon: app.icon, color: app.color,
                iconClass: (['ig', 'tw', 'discord', 'twitch'].includes(app.id) ? 'fa-brands ' : 'fa-solid ') + app.icon,
                description: en ? app.descriptionEn : app.description, essential: app.essential,
            }));
        },
        appOf: screen => phoneAppId(String(screen || '')),
        // Окно: экран телефона внутри элемента host (со всеми его кнопками и
        // генерацией). options.screen — открыть экран (id приложения);
        // options.hideApps — id приложений, которые у хозяина окна свои:
        // App Store в окне их не показывает.
        mountScreen: (host, options = {}) => mountPhoneScreen(host, options),
        unmountScreen: () => unmountPhoneScreen(),
        mounted: () => isPhoneMounted(),
        mountedScreen: () => mountedPhoneScreen(),

        runNotice: id => runNoticeAction(id),
        on: (type, fn) => onPhoneEvent(type, fn),
    });
}

export function installEngineApi() {
    const api = createEngineApi();
    try { window.glassPhoneEngine = api; } catch (_) { /* нет window в тестах */ }
    emitPhoneEvent('ready', { apiVersion: ENGINE_API_VERSION, version: GP_VERSION });
    return api;
}
