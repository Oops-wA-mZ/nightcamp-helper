import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const source = readFileSync(new URL('../nightcamp-helper.user.js', import.meta.url), 'utf8');
assert.match(source, /@version\\s+1\\.2\\.0/);
assert.match(source, /@grant\\s+GM_getValue/);
assert.match(source, /@grant\\s+GM_setValue/);
assert.match(source, /@grant\\s+GM_xmlhttpRequest/);
assert.match(source, /const escapeHtml/);
assert.match(source, /gmSet\\('nc_tg_token'/);
assert.doesNotMatch(source, /localStorage\\.setItem\\(['"]nc_tg_token/);
assert.match(source, /response\\.ok/);
assert.match(source, /result\\?\\.ok !== true/);
assert.match(source, /runRoutine\\(\\)\\.catch/);
assert.match(source, /hopVerified/);
assert.match(source, /targetRed/);
assert.match(source, /targetBlue/);
console.log('Static security checks passed.');
