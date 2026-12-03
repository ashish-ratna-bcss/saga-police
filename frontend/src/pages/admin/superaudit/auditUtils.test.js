import { describeLog, safeCell, toCsv } from './auditUtils';

test('describes sign-ins and searches in plain words', () => {
  expect(describeLog({ action: 'login_force', resource_type: 'user' })).toMatchObject({ category: 'signin', title: 'Signed in and ended another session' });
  expect(describeLog({ action: 'POST', resource_type: 'search', new_data: { query: 'abc', results: [1, 2] } })).toMatchObject({ category: 'search', title: 'Searched “abc”', note: '2 results' });
});

test('describes changes and deletions', () => {
  expect(describeLog({ action: 'PUT', resource_type: 'alerts', new_data: { status: 'x' } })).toMatchObject({ category: 'change', title: 'Updated alerts' });
  expect(describeLog({ action: 'update', resource_type: 'user', old_data: { a: 1, b: 1 }, new_data: { a: 2, b: 1 } }).note).toBe('a');
  expect(describeLog({ action: 'delete', resource_type: 'source', old_data: { name: 'Feed' } })).toMatchObject({ category: 'delete', title: 'Deleted source', note: 'Feed' });
});

test('exports cannot smuggle formulas', () => {
  expect(safeCell('=HYPERLINK("x")')).toBe('\'=HYPERLINK("x")');
  expect(toCsv([{ User: 'a "b"' }])).toBe('"User"\n"a ""b"""');
});
