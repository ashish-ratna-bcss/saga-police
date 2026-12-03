import fs from 'fs';
import path from 'path';

const guides = fs
  .readdirSync(__dirname)
  .filter((f) => f.endsWith('.js') && !f.endsWith('.test.js'))
  .map((f) => [f, require(path.join(__dirname, f)).default]);

const isText = (v) => typeof v === 'string' && v.length > 0;

// The renderer expects a fixed shape per block type; a wrong one shows up as "[object Object]" or a blank line.
test.each(guides)('%s has well formed blocks', (_, guide) => {
  const problems = [];
  (guide?.sections || []).forEach((section) => {
    (section.blocks || []).forEach((block, i) => {
      const at = `${section.id} block ${i} (${block.type})`;
      if (block.type === 'list' && !block.items.every(isText)) problems.push(at);
      if (block.type === 'steps' && !block.items.every((it) => isText(it.text))) problems.push(at);
      if (block.type === 'fields' && !block.items.every((it) => isText(it.name) && isText(it.text))) problems.push(at);
      if (block.type === 'table' && ![block.head, ...block.rows].every((row) => row.every((c) => typeof c === 'string'))) problems.push(at);
      if ((block.type === 'p' || block.type === 'callout') && !isText(block.text)) problems.push(at);
    });
  });
  expect(problems).toEqual([]);
});
