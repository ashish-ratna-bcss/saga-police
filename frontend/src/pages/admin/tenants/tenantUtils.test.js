import { webcrypto } from 'crypto';
import {
  slugify, splitDomains, joinDomains, backendPortFor, generatePassword,
  validateClient, buildPayload, buildServerSteps, sortByCreated, formatCreated,
} from './tenantUtils';

beforeAll(() => {
  Object.defineProperty(window, 'crypto', { value: webcrypto, configurable: true });
});

const form = (over = {}) => ({
  title: 'Odisha Police', description: 'x', logo: '', subdomain: 'odisha', extraDomains: '',
  full_name: 'A B', username: 'odisha', email: 'a@b.com', password: 'longpassword',
  resetPassword: false, max_users: '10', max_profiles: '50', allowed_pages: ['/dashboard'],
  ...over,
});
const other = { id: 1, username: 'goa', email: 'g@b.com', port: 3000, application_details: { domains: ['goa.blurasaga.com'] } };

test('slugify drops the product name and unsafe characters', () => {
  expect(slugify('Odisha Blura Saga!')).toBe('odisha');
  expect(slugify('Uttar Pradesh')).toBe('uttar-pradesh');
});

test('domains survive a split and join round trip', () => {
  const saved = ['goa.blurasaga.com', 'portal.goa.gov.in'];
  expect(joinDomains(splitDomains(saved))).toEqual(saved);
  expect(splitDomains(['portal.goa.gov.in'])).toEqual({ subdomain: '', extraDomains: 'portal.goa.gov.in' });
});

test('derives the backend port and never sends a frontend port', () => {
  expect(backendPortFor(3000)).toBe(5005);
  expect(backendPortFor(null)).toBeNull();
  expect(buildPayload(form())).not.toHaveProperty('port');
});

test('generated passwords mix character types and differ', () => {
  const a = generatePassword();
  expect(a).toHaveLength(16);
  [/[a-z]/, /[A-Z]/, /\d/, /[!@#$%^&*]/].forEach((re) => expect(a).toMatch(re));
  expect(generatePassword()).not.toBe(a);
});

test('accepts a good form and rejects clashes', () => {
  expect(validateClient(form(), { rows: [other] })).toEqual({});
  const errors = validateClient(
    form({ subdomain: 'goa', username: 'GOA', email: 'g@b.com' }),
    { rows: [other] }
  );
  expect(Object.keys(errors).sort()).toEqual(['email', 'subdomain', 'username']);
  expect(validateClient(form({ subdomain: 'www' }), {}).subdomain).toMatch(/reserved/);
});

test('editing keeps legacy values and only resets the password on request', () => {
  const editing = { id: 2, username: 'Old Name', application_details: { domains: [] } };
  const f = form({ subdomain: '', username: 'old name', password: '' });
  expect(validateClient(f, { rows: [editing], editing })).toEqual({});
  expect(buildPayload(f, { editing })).not.toHaveProperty('password');
  expect(buildPayload({ ...f, resetPassword: true, password: 'newpassword' }, { editing }).password).toBe('newpassword');
});

test('leaves report details to the server', () => {
  expect(buildPayload(form())).not.toHaveProperty('force_profile');
});

test('server commands are only built from safe values', () => {
  expect(buildServerSteps({ domain: 'a.com; rm -rf /', frontendPort: 3000, backendPort: 5000 })).toBeNull();
  expect(buildServerSteps({ domain: 'goa.blurasaga.com', frontendPort: 3000, backendPort: '' })).toBeNull();
  expect(buildServerSteps({ domain: 'goa.blurasaga.com', frontendPort: 3000, backendPort: 5000 })).toHaveLength(4);
});

test('clients are ordered by creation date without changing the input', () => {
  const rows = [
    { id: 1, created_at: '2026-01-05T10:00:00Z' },
    { id: 2 },
    { id: 3, created_at: '2026-03-01T10:00:00Z' },
  ];
  expect(sortByCreated(rows).map((r) => r.id)).toEqual([3, 1, 2]);
  expect(sortByCreated(rows, false).map((r) => r.id)).toEqual([2, 1, 3]);
  expect(rows.map((r) => r.id)).toEqual([1, 2, 3]);
});

test('a missing creation date is not shown as a made-up one', () => {
  expect(formatCreated(undefined)).toBeNull();
  expect(formatCreated('2026-03-01T10:00:00Z').date).toMatch(/2026/);
});

test('the tagline has to be typed; nothing is filled in silently', () => {
  expect(validateClient(form({ description: '  ' }), { rows: [] }).description).toBe('Enter a tagline.');
  expect(validateClient(form(), { rows: [] }).description).toBeUndefined();
});
