const test = require('node:test');
const assert = require('node:assert');
const { pickNextPort } = require('./user.application');

test('picks the next free tenant port', () => {
  assert.strictEqual(pickNextPort([]), 3000);
  assert.strictEqual(pickNextPort([3000, 3005, 8001, null]), 3006);
  assert.strictEqual(pickNextPort([3999, 4000]), 4001);
});
