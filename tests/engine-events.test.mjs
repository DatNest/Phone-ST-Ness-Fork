import test from 'node:test';
import assert from 'node:assert/strict';
import { useEngineSettings, attachExternalScreen, detachExternalScreen, externalScreenActive, externalScreenInfo, onPhoneEvent, emitPhoneEvent, phoneChanged } from '../engine-events.js';

test('own phone hides only while an external screen is attached and the player chose it', () => {
    const settings = { isEnabled: true, externalScreen: true };
    useEngineSettings(() => settings);
    assert.equal(externalScreenActive(), false, 'no screen attached: the phone must stay usable');
    attachExternalScreen({ id: 'hud', name: 'TavernOS HUD' });
    assert.deepEqual(externalScreenInfo(), { id: 'hud', name: 'TavernOS HUD' });
    assert.equal(externalScreenActive(), true);
    settings.externalScreen = false;
    assert.equal(externalScreenActive(), false, 'setting off');
    settings.externalScreen = true;
    settings.isEnabled = false;
    assert.equal(externalScreenActive(), false, 'phone disabled');
    settings.isEnabled = true;
    detachExternalScreen('other');
    assert.equal(externalScreenActive(), true, 'a different screen id does not detach');
    detachExternalScreen('hud');
    assert.equal(externalScreenActive(), false);
});

test('listeners: typed and wildcard, a throwing listener does not stop others, off works', () => {
    const seen = [];
    const offA = onPhoneEvent('notify', event => seen.push(['a', event.text]));
    onPhoneEvent('notify', () => { throw new Error('boom'); });
    const offAll = onPhoneEvent('*', event => seen.push(['*', event.type]));
    const warn = console.warn; console.warn = () => {};
    try { emitPhoneEvent('notify', { text: 'hi' }); } finally { console.warn = warn; }
    assert.deepEqual(seen, [['a', 'hi'], ['*', 'notify']]);
    offA(); offAll();
    console.warn = () => {};
    try { emitPhoneEvent('notify', { text: 'again' }); } finally { console.warn = warn; }
    assert.equal(seen.length, 2);
});

test('changes of one turn arrive as a single changed event with all kinds', async () => {
    const events = [];
    const off = onPhoneEvent('changed', event => events.push(event.kinds));
    phoneChanged('message'); phoneChanged('sms'); phoneChanged('message');
    await new Promise(resolve => setTimeout(resolve, 5));
    off();
    assert.deepEqual(events, [['message', 'sms']]);
});
