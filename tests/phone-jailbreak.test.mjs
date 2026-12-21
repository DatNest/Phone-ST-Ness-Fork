import test from 'node:test';
import assert from 'node:assert/strict';
import { applyPhoneTextRules, buildPhoneJailbreakPrompt } from '../phone-jailbreak.js';

test('Literal rules replace every occurrence, including literal @@', () => {
    assert.equal(applyPhoneTextRules('@@ hi @@', [{ enabled: true, mode: 'literal', find: '@@', replace: 'at' }], false), 'at hi at');
});

test('Regex rules are global without requiring a g flag', () => {
    assert.equal(applyPhoneTextRules('a   b  c', [{ enabled: true, mode: 'regex', find: '\\s{2,}', replace: ' ' }], false), 'a b c');
});

test('An empty replacement removes every match', () => {
    assert.equal(applyPhoneTextRules('x REMOVE y REMOVE', [{ enabled: true, mode: 'literal', find: 'REMOVE', replace: '' }], false), 'x  y ');
});

test('HTML tags, macros, URLs and opaque JSON fields are preserved', () => {
    const prose = 'cat <cat> {{cat}} https://cat.example';
    assert.equal(applyPhoneTextRules(prose, [{ enabled: true, find: 'cat', replace: 'dog' }], false), 'dog <cat> {{cat}} https://cat.example');
    const promptJson = '{"schema":{"text":"cat"}} cat';
    assert.equal(applyPhoneTextRules(promptJson, [{ enabled: true, find: 'cat', replace: 'dog' }], false), '{"schema":{"text":"cat"}} dog');
    const json = JSON.parse(applyPhoneTextRules('{"text":"cat <b>cat</b>","id":"cat","url":"https://cat.example","handle":"@cat","messageId":"cat"}', [
        { enabled: true, find: 'cat', replace: 'dog' },
    ]));
    assert.deepEqual(json, { text: 'dog <b>dog</b>', id: 'cat', url: 'https://cat.example', handle: '@cat', messageId: 'cat' });
});

test('Disabled and invalid rules do not break processing', () => {
    assert.equal(applyPhoneTextRules('a [x] b', [
        { enabled: false, find: 'a', replace: 'z' },
        { enabled: true, mode: 'regex', find: '[', replace: 'z' },
    ], false), 'a [x] b');
});

test('Jailbreak text is appended only when enabled', () => {
    assert.equal(buildPhoneJailbreakPrompt('Prompt', false, 'Extra'), 'Prompt');
    assert.equal(buildPhoneJailbreakPrompt('Prompt', true, 'Extra'), 'Prompt\n\nExtra');
});
