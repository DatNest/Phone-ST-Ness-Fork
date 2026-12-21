import { phoneWardrobeOptions, isPhoneWardrobeMode } from './phone-wardrobe-mode.js';
import { DEFAULT_IMAGE_DESCRIPTION_LIMIT, normalizeImageDescriptionLimit } from './image-description-limit.js';
import { isPhoneOnlyClockMessage } from './story-clock-guard.js';
import { registerPhoneSettings } from './phone-settings.js';
import { clockPostCount } from './story-clock-sync.js';
import { smsMarkerConfig,compileSmsTemplate,buildMarkedSmsSnapshot,recentSmsPosts,defaultSmsMarkers } from './rp-sms-markers.js';
import { normalizePhoneTokenLimit } from './clock-token-limit.js';

import { eventSource, event_types, saveSettingsDebounced, saveChatConditional } from '../../../../script.js';
import { getSettings, getMeta, saveMeta, GP_VERSION, invalidateChatCache, invalidateStoryClockCache, getRpDateTime, factoryReset, wipePhoneTraces, captureRoleplayOutgoing, syncMarkedRoleplaySms, isAppJournal, setPhoneQuietMode, getRpMarkerSettings, rpMarkersShared, setRpMarkersShared, saveRpMarkerSettings, isPhoneAppInstalled } from './state.js';
import { updatePhoneInjection } from './prompts.js';
import { syncPhoneStoryClock, cancelStoryClockSync, refreshStoryClockStatus, initUI, checkNewIncoming, resetIncomingCounters, updateFabBadge, render, isPhoneOpen, closePhone, applySkin, applyWallpaper, applyChatHiding, toast, notifyBankReminders, notifyDeliveries, deliverScamSms } from './ui.js';
import { harvestSocialTags, setUserHandle, getUserHandle, listIigProfiles, listIigStyles, listImageBuckets, currentExtModel, stripFakeJournal } from './social.js';
import { harvestBankTags } from './bank.js';
import { harvestPlanTags } from './plans.js';
import { harvestPhoneCalls, getCalls, endPhoneCall } from './calls.js';
import { clearPhoneNotifications } from './phone-notifications.js';
import { notifyIncomingCall } from './ui.js';
import { openInstagram, instagramEventVisible } from './ui.js';
import { harvestInstagramTags, flushInstagramJournal } from './instagram.js';
import { igEventText } from './instagram-state.js';
import { harvestChannelTags, harvestAnonTags, harvestAnonBust, ANON_NAME } from './channels.js';
import { maybeScamSms } from './scam.js';
import { trDom } from './i18n.js';
import { buildReport, clearLog } from './debug-log.js';
import { listPhoneImageBlocks } from './external-image-blocks.js';
import { roleplayCast } from './narrator-context.js';
import { handleNpcInitiativeTurn, initializeNpcInitiative } from './npc-initiative.js';
import { PHONE_SOCIAL_PROMPT_DEFAULTS, normalizedSocialPrompts } from './social-prompt-overrides.js';
import { installEngineApi } from './engine-api.js';
import { onPhoneEvent, phoneChanged, externalScreenActive, useEngineSettings } from './engine-events.js';
useEngineSettings(getSettings);

// ── CSS ──
const cssId = 'glassphone-css';
let onExternalBlocksChanged = () => {};
let refreshPhoneImageBlocks = () => {};
if (!document.getElementById(cssId)) {
    const link = document.createElement('link');
    link.id = cssId;
    link.rel = 'stylesheet';
    // Путь берём от самого модуля: папку расширения можно переименовать,
    // стили всё равно найдутся (жёсткий путь ломался после переименования)
    link.href = new URL('./style.css', import.meta.url).href + '?t=' + Date.now();
    document.head.appendChild(link);
}

// ── Controls for the Settings app inside the phone ──
let refreshRpMarkerForm=()=>{};
function setupSettingsPanel() {
    const s = getSettings();
    const html = `
<div class="gp-settings-panel" id="gp-settings-drawer">
    <div class="gp-settings-header">
        <div class="gp-settings-title">
            <span class="gp-settings-status-dot" aria-hidden="true"></span>
            <span><b>Телефон</b><small id="gp-settings-status"></small></span>
        </div>
        <select id="gp-set-lang" class="text_pole gp-settings-language" aria-label="Язык / Language">
            <option value="ru" ${s.lang !== 'en' ? 'selected' : ''}>Русский</option>
            <option value="en" ${s.lang === 'en' ? 'selected' : ''}>English</option>
        </select>
        
    </div>
    <div class="gp-settings-body">
        <div class="gp-settings-quick">
            <label><input type="checkbox" id="gp-set-enabled" ${s.isEnabled ? 'checked' : ''}><span>Включено</span></label>
            <label><input type="checkbox" id="gp-set-fab" ${s.showFab ? 'checked' : ''}><span>Плавающая кнопка</span></label>
            <label><input type="checkbox" id="gp-set-external" ${s.externalScreen ? 'checked' : ''}><span>Экран в TavernOS HUD<small id="gp-external-hint">Телефон работает как движок, а показывает его HUD. Без HUD открывается как обычно.</small></span></label>
            <label><input type="checkbox" id="gp-set-inject" ${s.injectPrompt ? 'checked' : ''}><span>Инструкции для модели</span></label>
            <label><input type="checkbox" id="gp-set-quiet" ${s.quietMode ? 'checked' : ''}><span>Приостановить входящие<small class="gp-quiet-hint">Отключает инициативные SMS и звонки. Звука звонков в телефоне нет.</small></span></label>
        </div>

        <details class="gp-settings-group">
            <summary><i class="fa-solid fa-layer-group"></i><span><b>Модель и контекст</b><small>Профиль, история и параметры ответа</small></span><i class="fa-solid fa-chevron-down gp-settings-chevron"></i></summary>
            <div class="gp-settings-group-body gp-settings-grid">
                <label class="gp-settings-field"><span>Глубина инжекта</span><input type="number" id="gp-set-depth" class="text_pole gp-settings-number" min="0" max="100" step="1" value="${Math.max(0, Number(s.injectDepth) || 0)}"><small>0 — перед последним ходом</small></label>
                <label class="gp-settings-field"><span>Максимум токенов (max_tokens)</span><input type="number" id="gp-set-maxtokens" class="text_pole gp-settings-number" min="0" step="1" inputmode="numeric" value="${normalizePhoneTokenLimit(s.socialMaxTokens)}"><small>0 = из пресета выбранного профиля или текущего API. Любое другое число — лимит запроса.</small></label>
                <label class="gp-settings-field gp-settings-wide"><span>Профиль генерации телефона</span><span class="gp-settings-control-row"><select id="gp-set-profile" class="text_pole"></select><button class="menu_button gp-settings-icon-button" id="gp-profile-test" type="button" title="Проверить профиль (маленький запрос)" aria-label="Проверить профиль (маленький запрос)"><i class="fa-solid fa-plug-circle-check"></i></button></span><small>SMS, Direct, звонки и соцсети. Без выбранного профиля — текущий API.</small></label>
                <label class="gp-settings-field"><span>Контекст соцсетей</span><select id="gp-set-ctxmode" class="text_pole"><option value="rich" ${s.socialContextMode !== 'lite' ? 'selected' : ''}>История + лорбук + карточка бота</option><option value="lite" ${s.socialContextMode === 'lite' ? 'selected' : ''}>Только срез истории</option></select><small>SMS, Direct и звонки всегда получают карточку, лорбук и историю ролевой. Чужие переписки исключены.</small></label>
                <label class="gp-settings-field gp-settings-wide"><span>Ролевая с нарратором</span><span class="gp-settings-checks"><label><input type="checkbox" id="gp-set-narrator" ${getMeta().narratorMode ? 'checked' : ''}><span>Мультиперсонажный режим (для этого чата)</span></label></span><small>Карточка описывает целый мир. Телефон выбирает действующих лиц по истории, карточке и лорбуку, а Narrator не становится аккаунтом. Записи об аккаунтах не создаются автоматически.</small></label>
                <div class="gp-settings-wide gp-settings-field" style="gap:6px">
                    <span>Инициатива персонажей</span>
                    <label class="checkbox_label"><input id="gp-set-npcinitiative" type="checkbox" ${s.npcInitiativeEnabled !== false ? 'checked' : ''}> <span>NPC сами пишут и звонят после событий ролевой</span></label>
                    <div class="gp-settings-control-row" style="flex-wrap:wrap;gap:10px">
                        <label>SMS: каждые <input id="gp-set-npcsms" class="text_pole" type="number" min="1" max="100" value="${Math.min(100,Math.max(1,Number(s.npcSmsEvery)||2))}" style="width:65px"> RP-ответа</label>
                        <label>Звонки: каждые <input id="gp-set-npccall" class="text_pole" type="number" min="1" max="100" value="${Math.min(100,Math.max(1,Number(s.npcCallEvery)||12))}" style="width:65px"> RP-ответов</label>
                    </div>
                    <div class="gp-settings-checks">
                    ${[['livingRandom','Случайный интервал 1–2 хода'],['livingGroups','Групповые переписки'],['livingPrivate','Личные переписки'],['livingPhotos','Фотографии из жизни'],['livingShares','Репосты соцсетей'],['livingMemes','Мемы из интернета (Wikimedia)']].map(([key,label])=>`<label class="checkbox_label"><input type="checkbox" data-living-key="${key}" ${s[key]!==false?'checked':''}><span>${label}</span></label>`).join('')}
                    </div>
                    <label>Лимит сообщений <input id="gp-set-livinglimit" type="number" class="text_pole" min="1" max="20" value="${Math.min(20,Math.max(1,Number(s.livingLimit)||8))}"></label>
                    <small>Проверка не гарантирует новых сообщений. Фото генерируются вручную. Мемы ищутся по открытому каталогу; запрос уходит внешнему сервису.</small>
                </div>
            </div>
        </details>
        <details class="gp-settings-group gp-rp-marker-group">
            <summary><i class="fa-solid fa-code"></i><span><b>Метки ролевой</b><small id="gp-marker-summary">Дата, время и SMS</small></span><i class="fa-solid fa-chevron-down gp-settings-chevron"></i></summary>
            <div class="gp-settings-group-body gp-settings-grid">
                <div class="gp-settings-wide gp-marker-scope">
                    <label class="gp-marker-scope-switch"><input type="checkbox" id="gp-set-marker-shared"><span>Общие метки для всех чатов</span></label>
                    <small id="gp-marker-scope-hint" aria-live="polite"></small>
                </div>
                <details class="gp-settings-wide gp-marker-section">
                    <summary><i class="fa-solid fa-clock"></i><span>Дата и время</span><i class="fa-solid fa-chevron-down gp-settings-chevron"></i></summary>
                    <div class="gp-marker-section-body">
                    <label class="gp-settings-field gp-settings-wide"><span>Откуда брать дату и время</span><select id="gp-set-clock-mode" class="text_pole"><option value="markers">Из меток в RP (без ИИ)</option><option value="ai">ИИ / HUD (старый режим)</option></select></label>
                    <div id="gp-clock-markers-fields" class="gp-settings-field gp-settings-wide" style="gap:8px">
                        <small>Читаются только два последних ролевых поста, сначала последний. Метки — точные фрагменты исходного текста, включая HTML. Время и дата ищутся отдельно; слова вроде «поздняя ночь» игнорируются. При отсутствии значения показывается прочерк, без запроса к модели.</small>
                        <label class="gp-settings-field"><span>Время — начало метки</span><input type="text" id="gp-set-clock-time-start" class="text_pole" maxlength="512" spellcheck="false" placeholder='time='></label>
                        <label class="gp-settings-field"><span>Время — конец метки</span><input type="text" id="gp-set-clock-time-end" class="text_pole" maxlength="512" spellcheck="false" placeholder='|'></label>
                        <label class="gp-settings-field"><span>Дата — начало метки (необязательно)</span><input type="text" id="gp-set-clock-date-start" class="text_pole" maxlength="512" spellcheck="false" placeholder='date='></label>
                        <label class="gp-settings-field"><span>Дата — конец метки (необязательно)</span><input type="text" id="gp-set-clock-date-end" class="text_pole" maxlength="512" spellcheck="false" placeholder='|'></label>
                        <small>Например: time=23:40 | поздняя ночь. Начало: time=, конец: |. Можно использовать буквальный HTML-тег или \\n для переноса строки. Метки чувствительны к регистру.</small>
                    </div>
                    <div id="gp-clock-ai-fields" class="gp-settings-field gp-settings-wide">
                        <label class="gp-settings-field gp-settings-wide"><span>Профиль синхронизации времени</span><select id="gp-set-clock-profile" class="text_pole"></select><small>По умолчанию — профиль генерации телефона.</small></label>
                        <label class="gp-settings-field gp-settings-wide"><span>Сколько последних RP-постов читать</span><input id="gp-set-clock-post-count" type="number" class="text_pole gp-settings-number" min="1" max="50" step="1" value="${clockPostCount(s.storyClockPostCount)}"><small>Лимит ответа — из пресета подключения.</small></label>
                    </div>
                    <div class="gp-settings-control-row"><button type="button" class="menu_button" id="gp-set-story-clock-refresh"><i class="fa-solid fa-rotate" aria-hidden="true"></i> Обновить время и дату</button></div>
                    <small id="gp-story-clock-status" class="gp-settings-wide gp-marker-result" aria-live="polite"></small>
                    </div>
                </details>
                <details class="gp-settings-wide gp-marker-section">
                    <summary><i class="fa-solid fa-comment-dots"></i><span>SMS из постов</span><i class="fa-solid fa-chevron-down gp-settings-chevron"></i></summary>
                    <div class="gp-marker-section-body">
                    <label class="gp-marker-scope-switch"><input type="checkbox" id="gp-set-sms-marker-enabled"><span>Читать оформленные сообщения без ИИ</span></label>
                    <label class="gp-settings-field"><span>Проверять</span><select id="gp-set-sms-marker-every" class="text_pole"><option value="1">После каждого RP-поста</option><option value="2">После каждого второго RP-поста</option></select></label>
                    <small>Автоматически проверяются два последних RP-поста, также при открытии телефона.</small>
                    <button type="button" class="menu_button" id="gp-set-sms-marker-preset"><i class="fa-solid fa-wand-magic-sparkles"></i> Формат Markdown-цитаты</button>
                    <label class="gp-settings-field"><span>Начало блока</span><input id="gp-set-sms-marker-start" class="text_pole" maxlength="512" spellcheck="false"></label>
                    <label class="gp-settings-field"><span>Конец блока</span><input id="gp-set-sms-marker-end" class="text_pole" maxlength="512" spellcheck="false"></label>
                    <label class="gp-settings-field"><span>Шаблон сообщения</span><input id="gp-set-sms-marker-template" class="text_pole" maxlength="512" spellcheck="false"><small>{time} — время, {name} — отправитель, {text} — содержимое, {to} — адресат, {date} — дата (необязательно). Поддерживаются Markdown, HTML, буквальные метки и \\n.</small></label>
                    <div class="gp-marker-example"><small>Пример исходного текста</small><code>&gt; ***18:10 | ААНГ:*** [Фото: кружка на столе]</code><small>Фото станет вложением с кнопкой генерации.</small></div>
                    <label class="gp-settings-field"><span>Ручная проверка</span><select id="gp-set-sms-marker-range" class="text_pole"><option value="2">Последние 2 RP-поста</option><option value="10">Последние 10 RP-постов</option><option value="30">Последние 30 RP-постов</option></select></label>
                    <button type="button" class="menu_button" id="gp-set-sms-marker-test"><i class="fa-solid fa-magnifying-glass"></i> Проверить и прочитать</button>
                    <div id="gp-sms-marker-status" class="gp-marker-result" aria-live="polite"></div>
                    <div id="gp-sms-marker-preview" class="gp-marker-preview" hidden></div>
                    </div>
                </details>
            </div>
        </details>
        <details class="gp-settings-group">
            <summary><i class="fa-solid fa-address-book"></i><span><b>Переписка и соцсети</b><small>Ник, анонимка и SMS</small></span><i class="fa-solid fa-chevron-down gp-settings-chevron"></i></summary>
            <div class="gp-settings-group-body gp-settings-grid">
                <label class="gp-settings-field"><span>Твой ник (@)</span><input type="text" id="gp-set-handle" class="text_pole" maxlength="21" placeholder="авто из имени"></label>
                <label class="gp-settings-field"><span>Узнать автора анонимки</span><input type="number" id="gp-set-anonprice" class="text_pole gp-settings-number" min="0" step="100" value="${Number(s.anonRevealPrice) || 2500}"><small>цена первого имени, дальше растёт</small></label>
                <div class="gp-settings-checks gp-settings-wide">
                    <label><input type="checkbox" id="gp-set-hide" ${s.hideSmsInChat !== false ? 'checked' : ''}><span>Скрывать смс-переписку из ленты чата</span></label>
                    <label><input type="checkbox" id="gp-set-scam" ${s.scamEnabled !== false ? 'checked' : ''}><span>Спам и мошенники в смс</span></label>
                    <label><input type="checkbox" id="gp-set-anon" ${s.anonChannel !== false ? 'checked' : ''}><span>Анонимка «Подслушано» в каналах</span></label>
                    <label><input type="checkbox" id="gp-set-prefill" ${s.usePrefill ? 'checked' : ''}><span>Префилл ответа</span></label>
                </div>
            </div>
        </details>

        <details class="gp-settings-group" id="gp-jailbreak-settings">
            <summary><i class="fa-solid fa-shield-halved"></i><span><b>JAILBREAK</b><small>Дополнительная инструкция и замены текста</small></span><i class="fa-solid fa-chevron-down gp-settings-chevron"></i></summary>
            <div class="gp-settings-group-body gp-settings-grid">
                <label class="gp-settings-field gp-settings-wide"><span><input type="checkbox" id="gp-set-jb-enabled" ${s.jailbreakEnabled ? 'checked' : ''}> Включить пользовательский jailbreak</span></label>
                <label class="gp-settings-field gp-settings-wide"><span>Текст jailbreak</span><textarea id="gp-set-jb-text" class="text_pole" rows="8" spellcheck="false"></textarea><small>Добавляется к текстовым запросам телефона. Не заменяет встроенные проверки структуры и данных.</small></label>
                <label class="gp-settings-field gp-settings-wide"><span><input type="checkbox" id="gp-set-jb-figspaces" ${s.jailbreakFigureSpaces ? 'checked' : ''}> Дополнительное правило форматирования пробелов</span></label>
                <label class="gp-settings-field gp-settings-wide"><span>Текст правила (можно редактировать)</span><textarea id="gp-set-jb-figspaces-text" class="text_pole" rows="5" spellcheck="false"></textarea><small>Это отдельная инструкция для модели. Её можно переписать, сократить или полностью очистить.</small></label>
                <div class="gp-settings-wide gp-jb-rules-heading"><b>Правила замены</b><small>Каждое правило применяется ко всем совпадениям. Пустая замена удаляет найденный фрагмент.</small></div>
                <div id="gp-jb-rules" class="gp-settings-wide"></div>
                <div class="gp-settings-wide gp-settings-control-row">
                    <button type="button" class="menu_button" id="gp-jb-add-rule"><i class="fa-solid fa-plus"></i> Добавить правило</button>
                    <button type="button" class="menu_button" id="gp-jb-save">Сохранить JAILBREAK</button>
                </div>
            </div>
        </details>

        <details class="gp-settings-group" id="gp-social-prompt-editor">
            <summary><i class="fa-solid fa-pen-to-square"></i><span><b>Редактор промптов телефона</b><small>Правки без редактирования форка · экспорт / импорт JSON</small></span><i class="fa-solid fa-chevron-down gp-settings-chevron"></i></summary>
            <div class="gp-settings-group-body gp-settings-grid">
                <p class="gp-settings-wide">Эти правила дополняют технический промпт, не заменяя проверку автора и формат JSON. Можно менять здесь или экспортировать файл, отредактировать в любом текстовом редакторе и импортировать обратно.</p>
                <label class="gp-settings-field gp-settings-wide"><span>Как пишут люди вообще</span><textarea data-social-prompt="global" class="text_pole" rows="5" spellcheck="false"></textarea></label>
                <label class="gp-settings-field gp-settings-wide"><span>Групповые SMS · стиль переписки</span><textarea data-social-prompt="groupSms" class="text_pole" rows="9" spellcheck="false"></textarea><small>Общий для всех групп. Заметки отдельного чата дополняют эти правила. JSON и проверка участников остаются в коде.</small></label>
                <label class="gp-settings-field gp-settings-wide"><span>Личные SMS · стиль переписки</span><textarea data-social-prompt="privateSms" class="text_pole" rows="9" spellcheck="false"></textarea><small>Для личных SMS и MMS. Общий промпт выше также применяется. Формат JSON и личность отправителя остаются в коде.</small></label>
                <label class="gp-settings-field gp-settings-wide"><span>X — лента постов</span><textarea data-social-prompt="twitterFeed" class="text_pole" rows="5" spellcheck="false"></textarea></label>
                <label class="gp-settings-field gp-settings-wide"><span>X — комментарии</span><textarea data-social-prompt="twitterComments" class="text_pole" rows="5" spellcheck="false"></textarea></label>
                <label class="gp-settings-field gp-settings-wide"><span>Instagram — посты</span><textarea data-social-prompt="instagramFeed" class="text_pole" rows="4" spellcheck="false"></textarea></label>
                <label class="gp-settings-field gp-settings-wide"><span>Instagram — комментарии</span><textarea data-social-prompt="instagramComments" class="text_pole" rows="4" spellcheck="false"></textarea></label>
                <label class="gp-settings-field gp-settings-wide"><span>Каналы и другие обсуждения</span><textarea data-social-prompt="channels" class="text_pole" rows="4" spellcheck="false"></textarea></label>
                <label class="gp-settings-field gp-settings-wide"><span>Atelier — аудитория и отзывы</span><textarea data-social-prompt="atelier" class="text_pole" rows="5" spellcheck="false"></textarea></label>
                <label class="gp-settings-field gp-settings-wide"><span>Другие реакции (OnlyFans)</span><textarea data-social-prompt="other" class="text_pole" rows="4" spellcheck="false"></textarea></label>
                <div class="gp-settings-wide gp-settings-control-row gp-social-prompt-actions">
                    <button class="menu_button" id="gp-social-prompts-save" type="button">Сохранить</button>
                    <button class="menu_button" id="gp-social-prompts-export" type="button">Экспорт JSON</button>
                    <label class="menu_button gp-prompt-import-button">Импорт JSON<input type="file" id="gp-social-prompts-import" accept=".json,application/json" hidden></label>
                    <button class="menu_button" id="gp-social-prompts-reset" type="button">По умолчанию</button>
                </div>
            </div>
        </details>

        <details class="gp-settings-group">
            <summary><i class="fa-solid fa-image"></i><span><b>Изображения</b><small>Модель, формат и промпты</small></span><i class="fa-solid fa-chevron-down gp-settings-chevron"></i></summary>
            <div class="gp-settings-group-body gp-settings-grid">
                <label class="gp-settings-field gp-settings-wide"><span>Текстовый профиль для изображений</span><select id="gp-set-imgtextprofile" class="text_pole"></select><small>Описание фотографий, подготовка внешности и Booru-тегов. Для чтения фото нужна vision-модель. Внешний блок сохраняет свой API.</small></label>
                <label class="gp-settings-field"><span>Максимум токенов для изображений</span><input type="number" id="gp-set-imgtexttokens" class="text_pole gp-settings-number" min="0" step="1" inputmode="numeric" value="${normalizePhoneTokenLimit(s.imageTextMaxTokens)}"><small>0 = из пресета отдельного профиля; если профиль не выбран — как у телефона.</small></label>
                <label class="gp-settings-field"><span>Максимум символов описания изображения</span><input type="number" id="gp-set-imgdescchars" class="text_pole gp-settings-number" min="1" step="1" inputmode="numeric" value="${normalizeImageDescriptionLimit(s.imageDescriptionMaxChars)}" ${s.imageDescriptionUnlimited===true?'disabled':''}><small>Для описаний MMS, фото, постов, сторис и каналов. По умолчанию ${DEFAULT_IMAGE_DESCRIPTION_LIMIT} символов.</small></label>
                <div class="gp-settings-checks"><label><input type="checkbox" id="gp-set-imgdescunlimited" ${s.imageDescriptionUnlimited===true?'checked':''}><span>Без ограничения длины описания</span></label><small>Не отменяет лимит токенов модели или генератора.</small></div>
                <label class="gp-settings-field gp-settings-wide"><span>Модель картинок</span><span class="gp-settings-control-row"><input type="text" id="gp-set-imgmodel" class="text_pole" list="gp-imgmodels" placeholder="авто"><datalist id="gp-imgmodels"></datalist><button class="menu_button gp-settings-icon-button" id="gp-imgmodel-refresh" type="button" title="Загрузить список моделей" aria-label="Загрузить список моделей"><i class="fa-solid fa-rotate"></i></button></span></label>
                <label class="gp-settings-field gp-hidden" id="gp-imgcfg-row"><span>Картинко-расширение</span><select id="gp-set-imgcfg" class="text_pole"></select></label>
                <label class="gp-settings-field"><span>Профиль картинко-расширения</span><select id="gp-set-imgprofile" class="text_pole"></select></label>
                <label class="gp-settings-field"><span>Стиль картинок телефона</span><select id="gp-set-imgstyle" class="text_pole"></select></label>
                 <label class="gp-settings-field gp-settings-wide"><span>Источник одежды по умолчанию · SP Imagen</span><select id="gp-set-wardrobe-mode" class="text_pole">${phoneWardrobeOptions(s.imageWardrobeMode)}</select><small>Можно изменить для отдельной картинки. Правила чтения гардероба берутся из актуальных настроек SP Imagen.</small></label>
                <label class="gp-settings-field gp-settings-wide"><span>Внешний блок для всех картинок телефона</span><span class="gp-settings-control-row"><select id="gp-set-imgblock" class="text_pole"></select><button id="gp-imgblock-refresh" class="menu_button gp-settings-icon-button" type="button" title="Обновить список блоков" aria-label="Обновить список блоков"><i class="fa-solid fa-rotate"></i></button></span><small>Блок составляет промпт через свой API. Используются его инструкции, шаблон и контекст. Если выбран блок, отдельный перевод в Booru-теги не запускается.</small></label>
                <div class="gp-settings-checks gp-settings-wide">
                    <label><input type="checkbox" id="gp-set-square" ${s.imageGenSquare !== false ? 'checked' : ''}><span>Картинки постов — квадрат 1:1</span></label>
                    <label><input type="checkbox" id="gp-set-tagmode" ${s.imgTagMode ? 'checked' : ''}><span>Booru-теги (для NovelAI/аниме-моделей)</span></label>
                    <label><input type="checkbox" id="gp-set-imgcontext" ${s.imageGenExtensionContext !== false ? 'checked' : ''}><span>Пресеты и лорбуки из расширения картинок</span></label>
                    <label><input type="checkbox" id="gp-set-extblocks" ${s.externalBlocks !== false ? 'checked' : ''}><span>Читать телефон из внешних блоков</span></label>
                </div>
                <label class="gp-settings-field"><span>Публичные посты</span><textarea id="gp-set-imgprompt-ig" class="text_pole" rows="3"></textarea></label>
                <label class="gp-settings-field"><span>Закрытые посты</span><textarea id="gp-set-imgprompt-of" class="text_pole" rows="3"></textarea></label>
                <label class="gp-settings-field"><span>Твич: чужой эфир</span><textarea id="gp-set-imgprompt-twwatch" class="text_pole" rows="3"></textarea></label>
                <label class="gp-settings-field"><span>Твич: свой эфир</span><textarea id="gp-set-imgprompt-twmy" class="text_pole" rows="3"></textarea></label>
                <div class="gp-settings-wide gp-settings-align-end"><button id="gp-imgprompt-apply" type="button" class="menu_button">Применить</button></div>
            </div>
        </details>

        <details class="gp-settings-group">
            <summary><i class="fa-solid fa-sliders"></i><span><b>Поведение</b><small>Журнал, инжект и плавающая кнопка</small></span><i class="fa-solid fa-chevron-down gp-settings-chevron"></i></summary>
            <div class="gp-settings-group-body">
                <div class="gp-settings-checks">
                    <label><input type="checkbox" id="gp-set-sociallog" ${s.socialLogToChat !== false ? 'checked' : ''}><span>Журнал соцсетей в чат</span></label>
                    <label><input type="checkbox" id="gp-set-rpsms" ${s.captureRoleplaySms !== false ? 'checked' : ''}><span>Переносить мои СМС из ролевой</span></label>
                    <label><input type="checkbox" id="gp-set-compact" ${s.compactRules ? 'checked' : ''}><span>Компактные правила в инжекте</span></label>
                    <label><input type="checkbox" id="gp-set-safearea" ${s.forceSafeArea ? 'checked' : ''}><span>Экран с системной панелью (сдвинуть телефон)</span></label>
                </div>
                <div class="gp-settings-actions">
                    <button class="menu_button gp-settings-reset" id="gp-reset-fab" type="button">Сбросить позицию кнопки</button>
                    <button class="menu_button gp-settings-reset" id="gp-show-report" type="button">Отчёт: последние действия</button>
                    <button class="menu_button gp-settings-reset gp-settings-danger" id="gp-wipe-chat" type="button">Очистить телефон в этом чате</button>
                    <button class="menu_button gp-settings-reset gp-settings-danger" id="gp-factory-reset" type="button">Сброс к заводским настройкам</button>
                </div>
                <pre id="gp-report-box" class="gp-report-box" hidden></pre>
            </div>
        </details>

        <div class="gp-settings-footer"><small id="gp-version-label"></small></div>
    </div>
</div>`;
    const holder=document.createElement('div');holder.innerHTML=html;
    registerPhoneSettings(holder.firstElementChild);
    // Значения назначаются как свойства DOM, не интерполируются в HTML:
    // кавычки и </textarea> в пользовательских промптах/CSS безопасны.
    $('#gp-set-imgmodel').val(s.imageGenModel || '');
    $('#gp-set-imgprompt-ig').val(s.imgPromptIg || '');
    $('#gp-set-imgprompt-of').val(s.imgPromptOf || '');
    $('#gp-set-imgprompt-twwatch').val(s.imgPromptTwWatch || '');
    $('#gp-set-imgprompt-twmy').val(s.imgPromptTwMy || '');
    // Источник настроек картинок. Строку показываем, только когда установлено
    // несколько расширений — иначе выбирать не из чего.
    {
        const sel = $('#gp-set-imgcfg');
        const buckets = listImageBuckets();
        $('#gp-imgcfg-row').toggleClass('gp-hidden', buckets.length < 2);
        sel.empty().append(`<option value="">Определять автоматически</option>`);
        for (const b of buckets) {
            const note = b.ready ? (b.model || b.apiType) : 'не настроено';
            sel.append($('<option>').val(b.key).text(`${b.key} — ${note}`));
        }
        if (s.imageCfgKey && !buckets.some(b => b.key === s.imageCfgKey)) s.imageCfgKey = '';
        sel.val(s.imageCfgKey || '');
        sel.off('change.gp').on('change.gp', function () {
            getSettings().imageCfgKey = String($(this).val() || '');
            $('#gp-imgmodels').empty();   // модели и профили относятся к прежнему расширению
            // Профили и стили принадлежат прежнему расширению — сбрасываем,
            // иначе телефон рисовал бы чужими настройками
            getSettings().imageGenProfileId = '';
            getSettings().imageGenStyleId = '';
            saveSettingsDebounced();
            $('#gp-set-imgprofile').empty().append($('<option>').val('').text('Как в основном чате'));
            $('#gp-set-imgstyle').empty().append($('<option>').val('').text('Как в основном чате'));
        });
    }
    // Профили подключения картинко-расширения (общее ведро всех форков).
    // '' = телефон рисует через активный профиль основного чата
    {
        const sel = $('#gp-set-imgprofile');
        const profiles = listIigProfiles();
        sel.empty().append(`<option value="">Как в основном чате</option>`);
        for (const p of profiles) sel.append($('<option>').val(p.id).text(p.name));
        if (s.imageGenProfileId && !profiles.some(p => p.id === s.imageGenProfileId)) {
            s.imageGenProfileId = ''; // профиль удалили в расширении — тихий сброс
        }
        sel.val(s.imageGenProfileId || '');
        sel.off('change.gp').on('change.gp', function () {
            getSettings().imageGenProfileId = String($(this).val() || '');
            $('#gp-imgmodels').empty(); // список моделей от старого профиля устарел — ↻ перечитает
            saveSettingsDebounced();
        });
    }
    // Стиль картинок для телефона (стили расширения глобальные — не в профилях)
    {
        const sel = $('#gp-set-imgstyle');
        const styles = listIigStyles();
        sel.empty().append(`<option value="">Как в основном чате</option>`);
        for (const p of styles) sel.append($('<option>').val(p.id).text(p.name));
        if (s.imageGenStyleId && !styles.some(p => p.id === s.imageGenStyleId)) {
            s.imageGenStyleId = ''; // стиль удалили в расширении — тихий сброс
        }
        sel.val(s.imageGenStyleId || '');
        sel.off('change.gp').on('change.gp', function () {
            getSettings().imageGenStyleId = String($(this).val() || '');
            saveSettingsDebounced();
        });
    }
    refreshPhoneImageBlocks = () => {
        const selected = getSettings().imageGenBlockKey || '';
        const blocks = listPhoneImageBlocks();
        const select = $('#gp-set-imgblock').empty().append($('<option>').val('').text('Без внешнего блока'));
        for (const block of blocks) select.append($('<option>').val(block.key).text(block.label));
        if (selected && !blocks.some(block => block.key === selected)) {
            select.append($('<option>').val(selected).text('Выбранный блок недоступен — выберите заново'));
        }
        select.val(selected);
        try { trDom(document.getElementById('gp-settings-drawer')); } catch (_error) { /* ignore */ }
    };
    refreshPhoneImageBlocks();
    $('#gp-set-imgblock').on('focus', refreshPhoneImageBlocks).on('change', function () {
        getSettings().imageGenBlockKey = String($(this).val() || '');
        saveSettingsDebounced();
    });
    $('#gp-imgblock-refresh').on('click', refreshPhoneImageBlocks);
    // Перевод панели (en) — оригиналы хранятся на нодах, переключение обратимо
    const translatePanel = () => { try { trDom(document.getElementById('gp-settings-drawer')); } catch (e) { /* ignore */ } };
    const updatePanelStatus = () => {
        const enabled = getSettings().isEnabled;
        const status = document.getElementById('gp-settings-status');
        document.getElementById('gp-settings-drawer')?.classList.toggle('gp-settings-disabled', !enabled);
        if (status) status.textContent = getSettings().lang === 'en'
            ? (enabled ? 'Enabled' : 'Disabled')
            : (enabled ? 'Включён' : 'Выключен');
    };
    $('#gp-set-lang').on('click mousedown', event => event.stopPropagation());
    translatePanel();
    updatePanelStatus();
    $('#gp-set-lang').on('change', function () {
        getSettings().lang = this.value === 'en' ? 'en' : 'ru';
        saveSettingsDebounced();
        translatePanel();
        updatePanelStatus();
        if (isPhoneOpen()) render();
    });
    $('#gp-set-enabled').on('change', function () {
        getSettings().isEnabled = this.checked;
        saveSettingsDebounced();
        updatePhoneInjection();
        updateFabBadge();
        updatePanelStatus();
    });
    $('#gp-set-fab').on('change', function () {
        getSettings().showFab = this.checked;
        saveSettingsDebounced();
        updateFabBadge();
    });
    $('#gp-set-external').on('change', function () {
        // То же, что setExternalScreen из API: закрыть свой экран, сказать HUD
        window.glassPhoneEngine?.setExternalScreen?.(this.checked);
    });
    $('#gp-set-inject').on('change', function () {
        getSettings().injectPrompt = this.checked;
        saveSettingsDebounced();
        updatePhoneInjection();
    });
    $('#gp-set-quiet').on('change', function () {
        if (!setPhoneQuietMode(this.checked)) return;
        if (this.checked) {
            clearPhoneNotifications();
            for (const call of getCalls().history) {
                if (['ringing', 'connecting', 'active'].includes(call.status)) endPhoneCall(call.id);
            }
        }
        saveSettingsDebounced();
        resetIncomingCounters();
        updatePhoneInjection();
        if (isPhoneOpen()) render();
    });
    $('#gp-set-depth').on('change', function () {
        const value = Math.max(0, Math.min(100, parseInt(this.value) || 0));
        this.value = value;
        getSettings().injectDepth = value;
        saveSettingsDebounced();
        updatePhoneInjection();
    });
    $('#gp-set-npcinitiative').on('change', function () {
        getSettings().npcInitiativeEnabled = this.checked;
        initializeNpcInitiative();
        saveSettingsDebounced();
    });
    $('#gp-set-npcsms, #gp-set-npccall').on('change', function () {
        const key = this.id === 'gp-set-npcsms' ? 'npcSmsEvery' : 'npcCallEvery';
        const value = Math.min(100,Math.max(1,Math.trunc(Number(this.value)||1)));
        this.value = value;
        getSettings()[key] = value;
        saveSettingsDebounced();
    });
    $('[data-living-key]').on('change',function(){getSettings()[this.dataset.livingKey]=this.checked;saveSettingsDebounced();});
    $('#gp-set-livinglimit').on('change',function(){this.value=Math.min(20,Math.max(1,Math.trunc(Number(this.value)||8)));getSettings().livingLimit=Number(this.value);saveSettingsDebounced();});
    $('#gp-set-scam').on('change', function () {
        getSettings().scamEnabled = this.checked;
        saveSettingsDebounced();
    });
    $('#gp-set-hide').on('change', function () {
        getSettings().hideSmsInChat = this.checked;
        saveSettingsDebounced();
        applyChatHiding();
    });
    // Ник юзера хранится per-chat (в метаданных) — подставляем при открытии панели
    try { $('#gp-set-handle').val(getUserHandle().replace(/^@/, '')); } catch (e) { /* чат ещё не загружен */ }
    $('#gp-set-handle').on('change', function () {
        setUserHandle(this.value);
        updatePhoneInjection();
    });
    $('#gp-set-maxtokens').on('change', function () {
        const value = normalizePhoneTokenLimit(this.value);
        this.value = value;
        getSettings().socialMaxTokens = value;
        saveSettingsDebounced();
    });
    $('#gp-set-imgmodel').on('change', function () {
        const st = getSettings();
        st.imageGenModel = this.value.trim();
        // Запоминаем, какая модель стояла в расширении: сменит её там —
        // телефон перестанет держаться за выбранную здесь
        st.imageGenModelBase = st.imageGenModel ? (currentExtModel() || '') : '';
        saveSettingsDebounced();
    });
    // Список моделей — из автоопределённого картинко-расширения
    $('#gp-imgmodel-refresh').on('click', async function () {
        const btn = $(this);
        btn.find('i').addClass('fa-spin');
        try {
            const mod = await import('./social.js');
            const models = await mod.fetchImageModels();
            $('#gp-imgmodels').html(models.map(m => `<option value="${$('<i>').text(m).html()}">`).join(''));
            toast(`Моделей: ${models.length} — открой поле, появится список`, 'fa-check');
        } catch (e) {
            console.warn('[GlassPhone] fetch models failed:', e);
            toast(`Не удалось: ${String(e?.message || e).slice(0, 50)}`, 'fa-circle-exclamation');
        } finally {
            btn.find('i').removeClass('fa-spin');
        }
    });
    $('#gp-set-wardrobe-mode').on('change',function(){const mode=String(this.value);if(isPhoneWardrobeMode(mode)){getSettings().imageWardrobeMode=mode;saveSettingsDebounced();}});
    $('#gp-set-square').on('change', function () {
        getSettings().imageGenSquare = this.checked;
        saveSettingsDebounced();
    });
    $('#gp-set-tagmode').on('change', function () {
        getSettings().imgTagMode = this.checked;
        saveSettingsDebounced();
    });
    $('#gp-set-imgcontext').on('change', function () {
        getSettings().imageGenExtensionContext = this.checked;
        saveSettingsDebounced();
    });
    $('#gp-set-rpsms').on('change', function () {
        getSettings().captureRoleplaySms = this.checked;
        saveSettingsDebounced();
        updatePhoneInjection();
    });
    $('#gp-set-extblocks').on('change', function () {
        getSettings().externalBlocks = this.checked;
        saveSettingsDebounced();
        invalidateChatCache();
        onExternalBlocksChanged();
    });
    // Промпты сохраняются сами, как только уходит фокус: «Применить» легко
    // не заметить, и генерация уходила со старым текстом
    const saveImgPrompts = () => {
        getSettings().imgPromptIg = $('#gp-set-imgprompt-ig').val() || '';
        getSettings().imgPromptOf = $('#gp-set-imgprompt-of').val() || '';
        getSettings().imgPromptTwWatch = $('#gp-set-imgprompt-twwatch').val() || '';
        getSettings().imgPromptTwMy = $('#gp-set-imgprompt-twmy').val() || '';
        saveSettingsDebounced();
    };
    $('#gp-set-imgprompt-ig, #gp-set-imgprompt-of, #gp-set-imgprompt-twwatch, #gp-set-imgprompt-twmy')
        .on('change blur', saveImgPrompts);
    $('#gp-imgprompt-apply').on('click', function () {
        saveImgPrompts();
        toast('Промпты картинок сохранены', 'fa-check');
    });
    $('#gp-set-safearea').on('change', function () {
        getSettings().forceSafeArea = this.checked;
        saveSettingsDebounced();
        document.body.classList.toggle('gp-native-shell', this.checked);
    });
    $('#gp-set-anon').on('change', function () {
        getSettings().anonChannel = this.checked;
        saveSettingsDebounced();
        updatePhoneInjection();
    });
    $('#gp-set-anonprice').on('change', function () {
        getSettings().anonRevealPrice = Math.max(0, Math.round(Number(this.value) || 0)) || 2500;
        saveSettingsDebounced();
    });
    $('#gp-set-sociallog').on('change', function () {
        getSettings().socialLogToChat = this.checked;
        saveSettingsDebounced();
    });
    $('#gp-set-compact').on('change', function () {
        getSettings().compactRules = this.checked;
        saveSettingsDebounced();
        updatePhoneInjection();
    });
    // Отчёт: последние запросы/действия телефона (когда в консоли пусто)
    $('#gp-show-report').on('click', function () {
        const box = document.getElementById('gp-report-box');
        if (!box) return;
        if (!box.hidden) { box.hidden = true; return; }
        box.textContent = buildReport(14);
        box.hidden = false;
        try {
            navigator.clipboard?.writeText(box.textContent);
            toast('Отчёт скопирован в буфер', 'fa-clipboard-check');
        } catch (e) { /* без буфера — просто показываем */ }
    });
    // Чистка данных телефона В ЭТОМ ЧАТЕ: контакты, переписки, соцсети, банк,
    // магазин, дискорд, заметки. Настройки расширения не трогаем.
    $('#gp-wipe-chat').on('click', async function () {
        if (!confirm('Стереть все данные телефона в ЭТОМ чате?\n\nУдалятся контакты, переписки, посты, банк, заказы, дискорд и заметки. Настройки расширения останутся.\n\nОтменить это будет нельзя.')) return;
        // Контакты и переписки строятся ИЗ ЧАТА: не убрав теги и строки
        // журнала из истории, телефон восстановит их при первом же скане
        const alsoChat = confirm('Убрать следы и из самой истории чата?\n\nЭто удалит служебные строки «Событие мира» и скрытые теги телефона из реплик. Без этого контакты и переписки вернутся при следующем сканировании.\n\nСообщения ролевой не пострадают.');
        factoryReset({ settings: false, chatData: true });
        let note = '';
        if (alsoChat) {
            const { removed, cleaned } = await wipePhoneTraces();
            note = ` · история: −${removed}, правок ${cleaned}`;
        }
        resetIncomingCounters();
        updatePhoneInjection();
        updateFabBadge();
        applyChatHiding();
        if (isPhoneOpen()) render();
        toast(`Данные телефона в этом чате стёрты${note}`, 'fa-broom');
    });

    // Полный сброс: настройки + данные текущего чата
    $('#gp-factory-reset').on('click', async function () {
        if (!confirm('Сбросить ВСЁ к заводскому состоянию?\n\nСлетят настройки расширения (тема, промпты, профили, язык) И данные телефона в этом чате.\n\nДанные в других чатах останутся — их чистить нужно там же, своей кнопкой.')) return;
        if (!confirm('Точно? Отменить это будет нельзя.')) return;
        const alsoChat = confirm('Убрать следы и из самой истории чата?\n\nЭто удалит служебные строки «Событие мира» и скрытые теги телефона из реплик. Без этого контакты и переписки вернутся при следующем сканировании.\n\nСообщения ролевой не пострадают.');
        factoryReset({ settings: true, chatData: true });
        if (alsoChat) await wipePhoneTraces();
        saveSettingsDebounced();
        resetIncomingCounters();
        applySkin();
        applyWallpaper();
        updatePhoneInjection();
        updateFabBadge();
        if (isPhoneOpen()) closePhone();
        applyChatHiding();
        toast('Сброшено к заводским настройкам', 'fa-broom');
        // Панель настроек построена из прежних значений — перечитываем
        $('#gp-settings-drawer').remove();
        setupSettingsPanel();
    });

    $('#gp-report-box').on('dblclick', function () {
        clearLog();
        this.textContent = buildReport(14);
    });
    $('#gp-reset-fab').on('click', function () {
        getSettings().fabPos = null;
        saveSettingsDebounced();
        const fab = document.getElementById('gp-fab');
        if (fab) {
            const vw = window.innerWidth, vh = window.innerHeight;
            fab.style.left = `${vw - 48 - 16}px`;
            fab.style.top = `${Math.round(vh * 0.55)}px`;
            fab.style.right = 'auto';
            fab.style.bottom = 'auto';
        }
        toast('Кнопка возвращена на место', 'fa-mobile-screen-button');
    });

    // Профиль подключения для соцсетей (из Connection Manager)
    const fillProfiles = () => {
        const sel = document.getElementById('gp-set-profile');
        if (!sel) return;
        const cur = getSettings().socialProfileId || '';
        let profiles = [];
        try {
            profiles = SillyTavern.getContext()?.extensionSettings?.connectionManager?.profiles || [];
        } catch (e) { /* ignore */ }
        sel.innerHTML = `<option value="">Текущий API (изолированно, без пресета)</option>`
            + profiles.map(p => `<option value="${p.id}" ${p.id === cur ? 'selected' : ''}>${$('<i>').text(p.name || p.id).html()}</option>`).join('');
        const alive = profiles.some(p => p.id === cur);
        sel.value = alive ? cur : '';
        // Профиль удалили или переименовали в Connection Manager: список
        // показывал «Текущий API», а в настройках лежал мёртвый id — и каждая
        // генерация падала с «профиль не найден». Сбрасываем по-настоящему.
        if (cur && !alive) {
            getSettings().socialProfileId = '';
            saveSettingsDebounced();
        }
    };
    const fillClockProfiles=()=>{
        const sel=document.getElementById('gp-set-clock-profile');if(!sel)return;
        const current=getSettings().storyClockProfileId||'';
        const profiles=SillyTavern.getContext()?.extensionSettings?.connectionManager?.profiles||[];
        sel.replaceChildren(new Option('Как у телефона',''));
        for(const p of profiles)sel.append(new Option(p.name||p.id,p.id));
        if(current&&!profiles.some(p=>p.id===current))sel.append(new Option('Недоступный профиль: '+current,current));
        sel.value=current;
    };
    fillClockProfiles();
    const fillImageTextProfiles = () => {
        const sel = document.getElementById('gp-set-imgtextprofile');
        if (!sel) return;
        const current = getSettings().imageTextProfileId || '';
        const profiles = SillyTavern.getContext()?.extensionSettings?.connectionManager?.profiles || [];
        sel.replaceChildren(new Option('Как у телефона',''));
        for (const p of profiles) sel.append(new Option(p.name || p.id, p.id));
        if (current && !profiles.some(p => p.id === current)) sel.append(new Option('Недоступный профиль: '+current,current));
        sel.value = current;
    };
    fillImageTextProfiles();
    $('#gp-set-imgtextprofile').on('mousedown focus', fillImageTextProfiles).on('change', function () {
        getSettings().imageTextProfileId = this.value;
        saveSettingsDebounced();
    });
    $('#gp-set-imgtexttokens').on('change', function () {
        const value = normalizePhoneTokenLimit(this.value);
        this.value = value;
        getSettings().imageTextMaxTokens = value;
        saveSettingsDebounced();
    });
    const saveImageDescriptionLimit=()=>{
        const field=document.getElementById('gp-set-imgdescchars'),unlimited=document.getElementById('gp-set-imgdescunlimited');
        if(!field||!unlimited)return;
        const settings=getSettings(),value=normalizeImageDescriptionLimit(field.value);
        settings.imageDescriptionMaxChars=value;settings.imageDescriptionUnlimited=unlimited.checked;
        field.value=value;field.disabled=unlimited.checked;
        saveSettingsDebounced();invalidateChatCache();updatePhoneInjection();
    };
    $('#gp-set-imgdescchars, #gp-set-imgdescunlimited').on('change',saveImageDescriptionLimit);
    const clockMarkerFields={'gp-set-clock-time-start':'storyClockTimeStart','gp-set-clock-time-end':'storyClockTimeEnd','gp-set-clock-date-start':'storyClockDateStart','gp-set-clock-date-end':'storyClockDateEnd'};
    function showClockMode(){
        const ai=getSettings().storyClockMode==='ai';
        $('#gp-clock-ai-fields').toggleClass('gp-hidden',!ai);
        $('#gp-clock-markers-fields').toggleClass('gp-hidden',ai);
    }
    $('#gp-set-clock-mode').val(getSettings().storyClockMode==='ai'?'ai':'markers').on('change',function(){
        cancelStoryClockSync();getSettings().storyClockMode=this.value==='ai'?'ai':'markers';
        saveSettingsDebounced();invalidateChatCache();showClockMode();refreshStoryClockStatus();
        if(getSettings().storyClockMode==='markers')void syncPhoneStoryClock();
    });
    for(const [id,key] of Object.entries(clockMarkerFields)){
        $('#'+id).on('change',function(){
            cancelStoryClockSync();saveRpMarkerSettings({[key]:this.value});
            refreshStoryClockStatus();
            if(getSettings().storyClockMode==='markers')void syncPhoneStoryClock();
        });
    }
    showClockMode();
    const markerFields={start:'gp-set-sms-marker-start',end:'gp-set-sms-marker-end',template:'gp-set-sms-marker-template',every:'gp-set-sms-marker-every'};
    refreshRpMarkerForm=()=>{
        const profile=getRpMarkerSettings(),shared=rpMarkersShared(),cfg=smsMarkerConfig(profile.rpSmsMarkers);
        $('#gp-set-marker-shared').prop('checked',shared);
        $('#gp-marker-scope-hint').text(shared?'Изменения действуют во всех подключённых чатах.':'Изменения сохраняются только в этом чате.');
        $('#gp-marker-summary').text(shared?'Общие · дата, время и SMS':'Этот чат · дата, время и SMS');
        for(const [id,key] of Object.entries(clockMarkerFields))$('#'+id).val(profile[key]);
        $('#gp-set-sms-marker-enabled').prop('checked',cfg.enabled);
        for(const [key,id] of Object.entries(markerFields))$('#'+id).val(cfg[key]);
        $('#gp-sms-marker-status').text('');
        $('#gp-sms-marker-preview').empty().prop('hidden',true);
    };
    refreshRpMarkerForm();
    $('#gp-set-marker-shared').on('change',function(){
        setRpMarkersShared(this.checked);refreshRpMarkerForm();refreshStoryClockStatus();
        if(getSettings().storyClockMode==='markers')void syncPhoneStoryClock();
    });
    const saveSmsMarkerConfig=({scan=false}={})=>{
        const cfg=smsMarkerConfig({enabled:$('#gp-set-sms-marker-enabled').prop('checked'),...Object.fromEntries(Object.entries(markerFields).map(([key,id])=>[key,$('#'+id).val()]))});
        const status=$('#gp-sms-marker-status'),preview=$('#gp-sms-marker-preview').empty().prop('hidden',true);
        try{compileSmsTemplate(cfg.template);if(!cfg.start.trim()||!cfg.end.trim()||cfg.start===cfg.end)throw Error('Укажи разные непустые границы блока.');
            saveRpMarkerSettings({rpSmsMarkers:cfg});
            if(!scan){status.text('Метки сохранены.');return;}
            const limit=Number($('#gp-set-sms-marker-range').val())||2;
            const {picked}=recentSmsPosts(SillyTavern.getContext()?.chat||[],m=>isPhoneOnlyClockMessage(m)||isAppJournal(m),limit);
            const snapshots=picked.map(({message})=>buildMarkedSmsSnapshot(message,cfg,getSettings().externalBlocks!==false));
            const found=snapshots.flatMap(s=>s.rows.slice(0,s.diagnostic?.matched||0)),matches=found.length,blocks=snapshots.reduce((n,s)=>n+(s.diagnostic?.blocks||0),0);
            const allowed=cfg.enabled&&!getSettings().quietMode&&isPhoneAppInstalled('list');
            if(allowed){const n=syncMarkedRoleplaySms({force:true,limit});if(n)saveChatConditional().catch(console.warn);
                invalidateChatCache();checkNewIncoming({silent:true});}
            const reason=!cfg.enabled?' · Только проверка: чтение выключено.':getSettings().quietMode?' · Входящие приостановлены.':!isPhoneAppInstalled('list')?' · Приложение SMS отключено.':'';
            status.text('Проверено постов: '+picked.length+' · Найдено сообщений: '+matches+' · Вложений: '+found.filter(r=>r.photoDesc).length+reason+(!matches?(blocks?' Границы найдены, но заголовки не совпали с шаблоном.':' В выбранных постах не найдены границы SMS.'): ''));
            for(const row of found.slice(-8)){const item=$('<div>').addClass('gp-marker-preview-row');item.append($('<b>').text(row.time+' · '+row.name+(row.to?' → '+row.to:'')),$('<small>').text(row.photoDesc?'Фото: '+row.photoDesc+(row.text?' · '+row.text:''):row.text));preview.append(item);}
            preview.prop('hidden',!found.length);
        }catch(e){status.text(String(e.message||e));}
    };
    $('#gp-set-sms-marker-enabled,#gp-set-sms-marker-every,#gp-set-sms-marker-start,#gp-set-sms-marker-end,#gp-set-sms-marker-template').on('change',()=>saveSmsMarkerConfig());
    $('#gp-set-sms-marker-test').on('click',()=>saveSmsMarkerConfig({scan:true}));
    $('#gp-set-sms-marker-preset').on('click',()=>{
        for(const key of ['start','end','template'])$('#'+markerFields[key]).val(defaultSmsMarkers[key]);
        $('#gp-set-sms-marker-enabled').prop('checked',true);
        saveSmsMarkerConfig({scan:true});
    });
    $('#gp-set-clock-post-count').on('change',function(){
        const count=clockPostCount(this.value);
        this.value=String(count);
        getSettings().storyClockPostCount=count;
        saveSettingsDebounced();
    });
    $('#gp-set-clock-profile').on('mousedown focus',fillClockProfiles).on('change',function(){
        getSettings().storyClockProfileId=this.value;saveSettingsDebounced();
    });
    fillProfiles();
    // Профили могли добавиться позже — обновляем список при открытии выпадашки
    $('#gp-set-profile').on('mousedown', fillProfiles);
    $('#gp-set-profile').on('change', function () {
        getSettings().socialProfileId = this.value;
        saveSettingsDebounced();
    });
    // Social prompt pack: editable without touching installed extension files.
    const promptFields=document.querySelectorAll('#gp-social-prompt-editor textarea[data-social-prompt]');
    const populateSocialPrompts=()=>{
        const saved=getSettings().socialPromptOverrides||{};
        for(const area of promptFields){const key=area.dataset.socialPrompt;
            area.value=Object.hasOwn(saved,key)?saved[key]:(PHONE_SOCIAL_PROMPT_DEFAULTS[key]||'');}
    };
    const saveSocialPrompts=()=>{
        const current={};
        for(const area of promptFields){if(area.value.length>12000)throw new Error('Промпт слишком длинный: '+area.dataset.socialPrompt);
            current[area.dataset.socialPrompt]=area.value;}
        getSettings().socialPromptOverrides=normalizedSocialPrompts(current);
        saveSettingsDebounced();
    };
    populateSocialPrompts();
    $('#gp-social-prompts-save').on('click',()=>{try{saveSocialPrompts();toast('Промпты соцсетей сохранены','fa-check');}catch(e){toast(String(e.message),'fa-circle-exclamation');}});
    $('#gp-social-prompts-export').on('click',()=>{
        try{saveSocialPrompts();const value=JSON.stringify({format:'glassphone-social-prompts',version:1,prompts:getSettings().socialPromptOverrides},null,2);
            const blob=new Blob([value],{type:'application/json'});const url=URL.createObjectURL(blob);
            const a=document.createElement('a');a.href=url;a.download='glassphone-social-prompts.json';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);}
        catch(e){toast(String(e.message),'fa-circle-exclamation');}
    });
    $('#gp-social-prompts-import').on('change',async function(){
        const file=this.files?.[0];this.value='';if(!file)return;
        try{if(file.size>100000)throw new Error('Файл слишком большой');
            const loaded=JSON.parse(await file.text());const input=loaded.format==='glassphone-social-prompts'?loaded.prompts:loaded;
            const updated=normalizedSocialPrompts(input);
            getSettings().socialPromptOverrides={...PHONE_SOCIAL_PROMPT_DEFAULTS,...updated};
            saveSettingsDebounced();populateSocialPrompts();toast('Промпты импортированы','fa-check');}
        catch(e){toast('Ошибка импорта: '+String(e.message),'fa-circle-exclamation');}
    });
    $('#gp-social-prompts-reset').on('click',()=>{if(!confirm('Вернуть стандартные промпты соцсетей?'))return;getSettings().socialPromptOverrides={};saveSettingsDebounced();populateSocialPrompts();toast('Стандартные промпты восстановлены','fa-check');});
    const refreshStoryClockForm=refreshStoryClockStatus;
    $('#gp-set-story-clock-refresh').on('click',async()=>{
        const result=await syncPhoneStoryClock({force:true});
        if(isPhoneOpen()&&result==='updated')toast('Сюжетное время синхронизировано','fa-clock');
    });
    refreshStoryClockForm();
    $('#gp-set-narrator').on('change', function () {
        getMeta().narratorMode = this.checked;
        saveMeta();
        toast(this.checked ? 'Режим нарратора включён для этого чата' : 'Режим нарратора выключен', 'fa-users');
    });
    $('#gp-set-ctxmode').on('change', function () {
        getSettings().socialContextMode = this.value;
        saveSettingsDebounced();
    });
    $('#gp-set-prefill').on('change', function () {
        getSettings().usePrefill = this.checked;
        saveSettingsDebounced();
    });

    const jailbreakRoot = document.getElementById('gp-jb-rules');
    const jailbreakRules = () => getSettings().jailbreakRules;
    $('#gp-set-jb-text').val(getSettings().jailbreakText || '');
    $('#gp-set-jb-figspaces-text').val(getSettings().jailbreakFigureSpacesText || '');
    const renderJailbreakRules = () => {
        if (!jailbreakRoot) return;
        jailbreakRoot.replaceChildren();
        jailbreakRules().forEach((rule, index) => {
            const row = document.createElement('div');
            row.className = 'gp-jb-rule';
            row.dataset.index = String(index);
            row.innerHTML = '<div class="gp-jb-rule-top"><label><input type="checkbox" class="gp-jb-enabled"><span>Включено</span></label><select class="text_pole gp-jb-mode" aria-label="Режим поиска"><option value="literal">Обычный текст</option><option value="regex">Regex</option></select><button type="button" class="menu_button gp-jb-remove" aria-label="Удалить правило"><i class="fa-solid fa-trash"></i></button></div><label class="gp-settings-field"><span>Что найти</span><input class="text_pole gp-jb-find" type="text" spellcheck="false"></label><label class="gp-settings-field"><span>На что заменить</span><input class="text_pole gp-jb-replace" type="text" spellcheck="false"></label>';
            row.querySelector('.gp-jb-enabled').checked = rule.enabled !== false;
            row.querySelector('.gp-jb-mode').value = rule.mode === 'regex' ? 'regex' : 'literal';
            row.querySelector('.gp-jb-find').value = String(rule.find ?? '');
            row.querySelector('.gp-jb-replace').value = String(rule.replace ?? '');
            jailbreakRoot.appendChild(row);
        });
    };
    const saveJailbreakForm = () => {
        const settings = getSettings();
        settings.jailbreakEnabled = $('#gp-set-jb-enabled').prop('checked');
        settings.jailbreakText = String($('#gp-set-jb-text').val() || '');
        settings.jailbreakFigureSpaces = $('#gp-set-jb-figspaces').prop('checked');
        settings.jailbreakFigureSpacesText = String($('#gp-set-jb-figspaces-text').val() || '');
        settings.jailbreakRules = [...(jailbreakRoot?.querySelectorAll('.gp-jb-rule') || [])].map((row, index) => ({
            id: String(jailbreakRules()[index]?.id || 'rule-' + (index + 1)),
            enabled: row.querySelector('.gp-jb-enabled').checked,
            mode: row.querySelector('.gp-jb-mode').value === 'regex' ? 'regex' : 'literal',
            find: row.querySelector('.gp-jb-find').value,
            replace: row.querySelector('.gp-jb-replace').value,
        }));
        saveSettingsDebounced();
    };
    renderJailbreakRules();
    $('#gp-jb-add-rule').on('click', () => {
        jailbreakRules().push({ id: 'rule-' + Date.now(), enabled: true, mode: 'literal', find: '', replace: '' });
        renderJailbreakRules();
        saveJailbreakForm();
    });
    $('#gp-jb-save').on('click', () => {
        saveJailbreakForm();
        toast('Настройки JAILBREAK сохранены', 'fa-check');
    });
    $('#gp-set-jb-enabled,#gp-set-jb-text,#gp-set-jb-figspaces,#gp-set-jb-figspaces-text').on('input change', saveJailbreakForm);
    jailbreakRoot?.addEventListener('change', saveJailbreakForm);
    jailbreakRoot?.addEventListener('input', saveJailbreakForm);
    jailbreakRoot?.addEventListener('click', event => {
        const remove = event.target.closest('.gp-jb-remove');
        if (!remove) return;
        const row = remove.closest('.gp-jb-rule');
        const index = Number(row?.dataset.index);
        if (Number.isInteger(index)) jailbreakRules().splice(index, 1);
        renderJailbreakRules();
        saveJailbreakForm();
    });
    // Проверка профиля подключения — показывает РЕАЛЬНУЮ ошибку (а не «API request failed»)
    $('#gp-profile-test').on('click', async function () {
        const btn = $(this);
        btn.find('i').removeClass('fa-plug-circle-check').addClass('fa-spinner fa-spin');
        try {
            const mod = await import('./social.js');
            const out = await mod.testSocialProfile();
            toast(`Профиль ОК: «${out}»`, 'fa-check');
        } catch (e) {
            const msg = String(e?.message || e).slice(0, 140);
            console.error('[GlassPhone] проверка профиля:', e);
            toast(`Профиль не отвечает: ${msg}`, 'fa-circle-exclamation');
        } finally {
            btn.find('i').removeClass('fa-spinner fa-spin').addClass('fa-plug-circle-check');
        }
    });

    // Обои и свой CSS переехали в приложение «Оформление» внутри телефона
    // (дублирование в панели расширения убрано по просьбе юзера)
}

jQuery(async () => {
    try {
        getSettings();
        setupSettingsPanel();
        initUI();
        // Внешний экран (TavernOS HUD): кнопка телефона прячется, пока он подключён
        onPhoneEvent('screen', () => {
            updateFabBadge();
            if (externalScreenActive() && isPhoneOpen()) closePhone();
            const box = document.getElementById('gp-set-external');
            if (box) box.checked = getSettings().externalScreen === true;
        });
        onPhoneEvent('changed', () => updateFabBadge());
        installEngineApi();
        let instagramJournalTimer;
        window.addEventListener('gp:instagram',({detail})=>{
            if(detail?.owner!==getMeta())return;
            const event=detail.event;
            if(getSettings().isEnabled&&!instagramEventVisible(event))toast('Instagram · '+igEventText(event),'fa-instagram',null,()=>openInstagram(event));
            clearTimeout(instagramJournalTimer);
            instagramJournalTimer=setTimeout(async()=>{await flushInstagramJournal();updatePhoneInjection();applyChatHiding();if(isPhoneOpen())render();},250);
        });
        updatePhoneInjection();
        // Первичный замер входящих без тостов
        setTimeout(() => {
            resetIncomingCounters();
            harvestInstagramTags();flushInstagramJournal();
            try { if(harvestBankTags()>0){updatePhoneInjection();if(isPhoneOpen())render();} } catch(error) { console.warn('[GlassPhone] Initial bank sync:',error); }
            try { for (const call of getCalls().history.filter(item => item.status === 'ringing')) notifyIncomingCall(call); }
            catch (error) { console.warn('[GlassPhone] Call notifications:', error); }
        }, 800);

        // ── Новые сообщения: пересчёт тредов, тосты, бейдж, обновление инжекции ──
        const onNewMessage = () => {
            if (!getSettings().isEnabled) return;
            invalidateChatCache();
            if(syncMarkedRoleplaySms())saveChatConditional().catch(console.warn);
            refreshStoryClockStatus();
            if (captureRoleplayOutgoing()) saveChatConditional().catch(error => console.warn('[GlassPhone] save RP SMS failed:', error));
            // Модель могла скопировать формат журнальной строки себе в пост —
            // убираем, пока телефон не спрятал весь ответ
            try { stripFakeJournal(); } catch (e) { /* ignore */ }
            checkNewIncoming();
            try { harvestInstagramTags(); } catch(error) { console.warn('[GlassPhone] Instagram:',error); }
            // Персонаж запостил из ролевой (теги tel:tweet / tel:insta) → в ленты + тост
            try {
                const { tweets, posts } = harvestSocialTags();
                if (tweets > 0) toast(`Новый твит в ленте`, 'fa-x-twitter');
                if (posts > 0) toast(`Новый пост в Instagram`, 'fa-instagram');
            } catch (e) { /* ignore */ }
            // Транзакции из ролевой (tel:bank) → баланс + тост
            try {
                const n = harvestBankTags();
                if (n > 0) toast(`Банк: ${n} ${n === 1 ? 'операция' : 'операции'} из ролевой`, 'fa-building-columns');
            } catch (e) { /* ignore */ }
            // Посты, которые ролевая опубликовала в каналах
            try {
                const { n, names } = harvestChannelTags();
                if (n > 0) toast(`Каналы: ${names.slice(0, 2).join(', ')}${names.length > 2 ? '…' : ''} · ${n} ${n === 1 ? 'новый пост' : 'новых постов'}`, 'fa-tower-broadcast');
            } catch (e) { /* ignore */ }
            // Анонимки из ролевой: сплетни и вопросы к ней через @
            try {
                const n = harvestAnonTags();
                if (n > 0) toast(`${ANON_NAME}: ${n} ${n === 1 ? 'новый пост' : 'новых постов'}`, 'fa-user-secret');
            } catch (e) { /* ignore */ }
            // Её саму пробили — это надо сказать громко
            try {
                for (const b of harvestAnonBust()) {
                    toast(`${b.who} узнал, что анонимку писала ты`, 'fa-user-secret');
                }
            } catch (e) { /* ignore */ }
            // Планы и даты, о которых договорились в сцене
            try {
                const n = harvestPlanTags();
                if (n > 0) toast(`Календарь обновлён: ${n}`, 'fa-calendar-check');
            } catch (e) { /* ignore */ }
            try { for (const call of harvestPhoneCalls()) notifyIncomingCall(call); } catch (e) { console.warn('[GlassPhone] Calls:', e); }
            notifyBankReminders();
            notifyDeliveries();   // курьер выехал / заказ приехал
            // Мошенники: редкий скам-смс (сам себя гейтит кулдауном и шансом)
            maybeScamSms().then(sms => { if (sms) deliverScamSms(sms); }).catch(() => {});
            updatePhoneInjection();
            applyChatHiding();
            setTimeout(applyChatHiding, 350); // второй проход — переживает ре-рендер ST
            phoneChanged('message');
            if (isPhoneOpen()) render();
        };
        initializeNpcInitiative();
        eventSource.on(event_types.MESSAGE_RECEIVED, onNewMessage);
        // ExtBlocks emits before writing its generated content to storage.
        // Defer one turn so background blocks are visible to the harvesters.
        onExternalBlocksChanged = () => setTimeout(onNewMessage, 0);
        eventSource.on('/extblocks/generated', () => onExternalBlocksChanged());
        eventSource.on('/fatpresets/change/extblocks', () => refreshPhoneImageBlocks());
        eventSource.on('/fatpresets/import/extblocks', () => refreshPhoneImageBlocks());
        if (event_types.GENERATION_ENDED) {
            eventSource.on(event_types.GENERATION_ENDED, onNewMessage);
            // After the RP response completes: no concurrent AI request with the narrator.
            eventSource.on(event_types.GENERATION_ENDED, () => {
                void handleNpcInitiativeTurn({notifyIncomingCall,checkNewIncoming,updateFabBadge:()=>{phoneChanged('npc');updateFabBadge();},render,isPhoneOpen})
                    .catch(e=>console.warn('[GlassPhone] NPC initiative:',e));
            });
        }
        eventSource.on(event_types.MESSAGE_SENT, () => {
            if (!getSettings().isEnabled) return;
            if(syncMarkedRoleplaySms())saveChatConditional().catch(console.warn);
            refreshStoryClockStatus();
            updatePhoneInjection();
            applyChatHiding();
            phoneChanged('sent');
            if (isPhoneOpen()) render();
        });
        if (event_types.USER_MESSAGE_RENDERED) {
            eventSource.on(event_types.USER_MESSAGE_RENDERED, () => applyChatHiding());
        }
        if (event_types.CHARACTER_MESSAGE_RENDERED) {
            eventSource.on(event_types.CHARACTER_MESSAGE_RENDERED, () => applyChatHiding());
        }

        // ── Правки истории: телефон просто пересобирается из чата ──
        const onEdit = () => {
            if (!getSettings().isEnabled) return;
            invalidateChatCache();
            if(syncMarkedRoleplaySms({force:true}))saveChatConditional().catch(console.warn);
            refreshStoryClockStatus();
            if (captureRoleplayOutgoing()) saveChatConditional().catch(error => console.warn('[GlassPhone] save RP SMS failed:', error));
            try { harvestSocialTags(); } catch (e) { /* ignore */ }
            try { harvestChannelTags(); harvestAnonTags(); harvestAnonBust(); } catch (e) { /* ignore */ }
            // Свайп уносит вариант ответа вместе с его деньгами: пересверяемся
            // сразу, иначе баланс держал бы списание до следующего сообщения
            try { harvestBankTags(); } catch (e) { /* ignore */ }
            try { harvestPlanTags(); } catch (e) { console.warn('[GlassPhone] Calendar tags:', e); }
            checkNewIncoming({ silent: true });
            applyChatHiding();
            phoneChanged('edit');
            if (isPhoneOpen()) render();
        };
        if (event_types.MESSAGE_DELETED) eventSource.on(event_types.MESSAGE_DELETED, onEdit);
        if (event_types.MESSAGE_EDITED) eventSource.on(event_types.MESSAGE_EDITED, onEdit);
        if (event_types.MESSAGE_UPDATED) eventSource.on(event_types.MESSAGE_UPDATED, onEdit);
        if (event_types.MESSAGE_SWIPED) eventSource.on(event_types.MESSAGE_SWIPED, onEdit);

        // ── Смена чата: новый источник правды, счётчики с нуля ──
        if (event_types.CHAT_CHANGED) {
            eventSource.on(event_types.CHAT_CHANGED, () => {
                cancelStoryClockSync();
                refreshRpMarkerForm();
                clearPhoneNotifications();
                clearTimeout(instagramJournalTimer);
                invalidateChatCache();
                refreshPhoneImageBlocks();
                setTimeout(() => {
                    invalidateChatCache();
                    resetIncomingCounters();
                    initializeNpcInitiative();
                    try { harvestSocialTags(); } catch (e) { /* ignore */ }
                    try { harvestBankTags(); } catch (e) { /* ignore */ }
                    try { harvestPlanTags(); } catch (e) { console.warn('[GlassPhone] Calendar tags:', e); }
                    try { for(const call of getCalls().history.filter(item=>item.status==='ringing'))notifyIncomingCall(call); } catch(e) { console.warn('[GlassPhone] Call notifications:',e); }
                    try { harvestInstagramTags();flushInstagramJournal(); } catch(error) { console.warn('[GlassPhone] Instagram:',error); }
                    updateFabBadge();
                    applySkin(); // Ness fork: immediately activate this chat's appearance.
                    updatePhoneInjection();
                    applyChatHiding();
                    // Ник юзера per-chat — обновляем поле в настройках
                    try { $('#gp-set-handle').val(getUserHandle().replace(/^@/, '')); } catch (e) { /* ignore */ }
                    try { invalidateStoryClockCache(); refreshRpMarkerForm(); refreshStoryClockForm(); } catch (e) { /* ignore */ }
                    phoneChanged('chat');
                    if (isPhoneOpen()) render();
                }, 150);
            });
        }

        // ── MutationObserver: ST пересобирает .mes при рендере/скролле — прячем заново.
        // Наблюдаем ТОЛЬКО childList (не attributes), чтобы не зациклиться на своём же classList.
        try {
            const chatEl = document.getElementById('chat');
            if (chatEl) {
                let pending = false;
                const observer = new MutationObserver(() => {
                    if (pending) return;
                    pending = true;
                    requestAnimationFrame(() => {
                        pending = false;
                        applyChatHiding();
                    });
                });
                observer.observe(chatEl, { childList: true, subtree: false });
            }
        } catch (e) {
            console.warn('[GlassPhone] hide-observer failed:', e);
        }

        // Первичное скрытие при загрузке
        setTimeout(applyChatHiding, 600);

        // Версия — в консоль и в панель настроек (сверка ПК ↔ айфон против стейл-синка)
        try { document.getElementById('gp-version-label').textContent = `Версия: ${GP_VERSION}`; } catch (e) { /* ignore */ }
    } catch (e) {
        console.error('[GlassPhone] FATAL:', e);
    }
});
