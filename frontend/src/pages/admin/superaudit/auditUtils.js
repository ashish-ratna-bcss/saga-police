/** Turns raw audit records into plain sentences for the superadmin audit screen. */

export const CATEGORIES = [
  { id: 'all', label: 'All' },
  { id: 'signin', label: 'Sign-ins' },
  { id: 'change', label: 'Changes' },
  { id: 'delete', label: 'Deletions' },
  { id: 'search', label: 'Searches' },
];

const SIGN_INS = {
  login: 'Signed in',
  login_force: 'Signed in and ended another session',
  failed_login: 'Failed sign-in',
  logout: 'Signed out',
};

const VERBS = {
  create: 'Created', post: 'Added', update: 'Updated', put: 'Updated', patch: 'Updated', delete: 'Deleted',
};

export const humanize = (value) =>
  String(value || '').replace(/[_-]+/g, ' ').trim().toLowerCase();

const sentence = (text) => text.charAt(0).toUpperCase() + text.slice(1);

const asObject = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : null);

const searchOf = (log) =>
  [asObject(log.new_data), asObject(log.details)].find((d) => d && (d.query !== undefined || Array.isArray(d.results)));

const changedKeys = (before, after) =>
  Object.keys({ ...before, ...after }).filter((k) => JSON.stringify(before[k]) !== JSON.stringify(after[k]));

export const describeLog = (log) => {
  const action = String(log?.action || '').toLowerCase();
  const resource = humanize(log?.resource_type) || 'record';

  if (SIGN_INS[action]) {
    return { category: 'signin', tone: action === 'failed_login' ? 'red' : 'violet', title: SIGN_INS[action], note: '' };
  }

  const search = searchOf(log);
  if (search || resource === 'search') {
    const count = Array.isArray(search?.results) ? search.results.length : search?.count;
    return {
      category: 'search',
      tone: 'sky',
      title: search?.query ? `Searched “${search.query}”` : 'Ran a search',
      note: count != null ? `${count} ${count === 1 ? 'result' : 'results'}` : '',
    };
  }

  if (action === 'manual_check') {
    return { category: 'change', tone: 'amber', title: `Ran a manual check on ${resource}`, note: '' };
  }

  const verb = VERBS[action] || sentence(humanize(action) || 'changed');
  const before = asObject(log?.old_data);
  const after = asObject(log?.new_data);
  const subject = after || before;
  const name = subject && (subject.name || subject.title || subject.handle || subject.username || subject.email || subject.keyword);
  let note = typeof name === 'string' ? name : '';
  if (!note && before && after) {
    const keys = changedKeys(before, after);
    note = keys.slice(0, 3).map(humanize).join(', ') + (keys.length > 3 ? ` +${keys.length - 3} more` : '');
  }

  const isDelete = action === 'delete';
  return {
    category: isDelete ? 'delete' : 'change',
    tone: isDelete ? 'red' : ['create', 'post'].includes(action) ? 'green' : 'amber',
    title: `${verb} ${resource}`,
    note,
  };
};

export const hasDetail = (log) =>
  [log?.old_data, log?.new_data, log?.details].some((v) => v && typeof v === 'object' && Object.keys(v).length > 0);

/** Spreadsheet apps run cells that start like a formula, so those are neutralised. */
export const safeCell = (value) => {
  const text = String(value ?? '');
  return /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
};

export const toCsv = (records) => {
  if (!records.length) return '';
  const headers = Object.keys(records[0]);
  const quote = (v) => `"${safeCell(v).replace(/"/g, '""')}"`;
  return [headers.map(quote).join(','), ...records.map((r) => headers.map((h) => quote(r[h])).join(','))].join('\n');
};
