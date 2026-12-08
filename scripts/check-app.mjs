import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const html = fs.readFileSync('index.html', 'utf8');
const sw = fs.readFileSync('sw.js', 'utf8');
const manifestText = fs.readFileSync('manifest.json', 'utf8');
const manifest = JSON.parse(manifestText);
const rules = fs.readFileSync('firestore.rules', 'utf8');

const moduleScripts = [...html.matchAll(/<script\s+type=["']module["']\s*>([\s\S]*?)<\/script>/gi)];
assert.equal(moduleScripts.length, 1, 'Expected exactly one app module script');
new vm.Script(moduleScripts[0][1], { filename: 'index.html:inline-module.js' });
new vm.Script(sw, { filename: 'sw.js' });

assert.ok(manifest.name, 'Manifest name is required');
assert.ok(manifest.short_name, 'Manifest short_name is required');
assert.ok(Array.isArray(manifest.icons) && manifest.icons.length > 0, 'Manifest icons are required');
for (const icon of manifest.icons) {
  assert.ok(fs.existsSync(icon.src.replace(/^\.\//, '')), `Missing manifest icon: ${icon.src}`);
}

assert.ok(!html.includes('allow read, write: if true'), 'Unsafe Firestore rules found');
assert.ok(!html.includes('bard-frontend.firebaseapp.com'), 'Temporary host Firebase config found');
assert.ok(!html.includes('__initial_auth_token'), 'Temporary host token injection found');
assert.ok(!html.includes('snapshot: spaceObj'), 'Financial snapshot found in invitation payload');
assert.ok(!rules.includes('allow read, write: if true'), 'Unsafe Firestore rules found');
assert.ok(rules.includes('allow list: if false'), 'Firestore collection listing must be disabled');
assert.ok(rules.includes('request.auth != null'), 'Firestore reads/writes must require authentication');
assert.ok(rules.includes('room_[a-f0-9]{64}'), 'Firestore rule must restrict access to hashed room IDs');

const staticIds = new Set([...html.matchAll(/\bid=["']([^"']+)["']/g)].map(match => match[1]));
const referencedIds = new Set([...moduleScripts[0][1].matchAll(/getElementById\(["']([^"']+)["']\)/g)].map(match => match[1]));

assert.ok(html.includes('.bottom-nav-inner'), 'Bottom navigation layout styles are missing');
assert.ok(html.includes('grid-template-columns: repeat(4, minmax(0, 1fr))'), 'Bottom navigation must use four horizontal columns');
assert.ok(html.includes('class="bottom-nav-inner max-w-xl mx-auto px-1 pt-1.5"'), 'Bottom navigation container class is missing');
assert.ok(!html.includes('text-indigo-900>\n          <svg'), 'Malformed first navigation pill class attribute found');
const missingIds = [...referencedIds].filter(id => !staticIds.has(id));
assert.deepEqual(missingIds, [], `Missing static DOM ids: ${missingIds.join(', ')}`);

assert.ok(html.includes('function archiveCurrentMonth()'), 'Monthly archive function is missing');
assert.ok(html.includes('function resolveSyncConflict(choice)'), 'Conflict resolution is missing');
assert.ok(html.includes('function createSecureRoomCode()'), 'Cryptographic invitation code generator is missing');

console.log('App validation passed');
