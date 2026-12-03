/** Pure helpers for the superadmin client console. */

export const BASE_DOMAIN = process.env.REACT_APP_TENANT_BASE_DOMAIN || 'blurasaga.com';
export const RESERVED_SUBDOMAINS = ['www', 'api', 'blugate', 'mail', 'ftp', 'ns1', 'ns2'];

const SUBDOMAIN_RE = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/;
const HOSTNAME_RE = /^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
const USERNAME_RE = /^[a-z0-9._-]{3,30}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const slugify = (value) =>
  String(value || '')
    .toLowerCase()
    .replace(/blura\s*saga/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/g, '');

export const isValidHostname = (value) => HOSTNAME_RE.test(String(value || ''));

export const domainsOf = (row) =>
  Array.isArray(row?.application_details?.domains) ? row.application_details.domains : [];

/** Split saved domains into the primary "<name>.<base>" label and everything else. */
export const splitDomains = (domains) => {
  const suffix = `.${BASE_DOMAIN}`;
  const list = (domains || []).map((d) => String(d).trim().toLowerCase()).filter(Boolean);
  const index = list.findIndex(
    (d) => d.endsWith(suffix) && SUBDOMAIN_RE.test(d.slice(0, -suffix.length))
  );
  if (index === -1) return { subdomain: '', extraDomains: list.join(', ') };
  return {
    subdomain: list[index].slice(0, -suffix.length),
    extraDomains: list.filter((_, i) => i !== index).join(', '),
  };
};

export const joinDomains = ({ subdomain, extraDomains }) => {
  const primary = String(subdomain || '').trim().toLowerCase();
  const extras = String(extraDomains || '')
    .split(',')
    .map((d) => d.trim().toLowerCase())
    .filter(Boolean);
  return [...new Set([...(primary ? [`${primary}.${BASE_DOMAIN}`] : []), ...extras])];
};

/** The server numbers each backend this far above the client's frontend port (3000 → 5005). */
export const BACKEND_PORT_OFFSET = 2005;
export const backendPortFor = (frontendPort) =>
  frontendPort ? Number(frontendPort) + BACKEND_PORT_OFFSET : null;

const randomInt = (max) => {
  const limit = Math.floor(0x100000000 / max) * max;
  const buf = new Uint32Array(1);
  do {
    window.crypto.getRandomValues(buf);
  } while (buf[0] >= limit);
  return buf[0] % max;
};

/** Cryptographically random password without look-alike characters. */
export const generatePassword = (length = 16) => {
  const sets = ['abcdefghijkmnpqrstuvwxyz', 'ABCDEFGHJKLMNPQRSTUVWXYZ', '23456789', '!@#$%^&*'];
  const all = sets.join('');
  const chars = sets.map((s) => s[randomInt(s.length)]);
  while (chars.length < length) chars.push(all[randomInt(all.length)]);
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
};

const isWholeNumber = (v) => /^\d+$/.test(String(v).trim());

/**
 * Field errors for the client form, keyed by field name.
 * `editing` is the saved row when editing; unchanged legacy values are not re-validated.
 */
export const validateClient = (form, { rows = [], editing = null } = {}) => {
  const errors = {};
  const others = rows.filter((r) => r.id !== editing?.id);
  const lower = (v) => String(v || '').trim().toLowerCase();

  if (!form.title.trim()) errors.title = 'Enter the client name.';
  if (!form.description.trim()) errors.description = 'Enter a tagline.';

  const sub = lower(form.subdomain);
  if (!sub && !editing) errors.subdomain = 'Enter a subdomain.';
  else if (sub && !SUBDOMAIN_RE.test(sub)) errors.subdomain = 'Use letters, numbers and hyphens only.';
  else if (RESERVED_SUBDOMAINS.includes(sub)) errors.subdomain = `"${sub}" is reserved.`;

  const domains = joinDomains(form);
  const savedDomains = domainsOf(editing).map(lower);
  const badDomain = domains.find((d) => !savedDomains.includes(d) && !isValidHostname(d));
  const takenDomain = domains.find((d) => others.some((r) => domainsOf(r).map(lower).includes(d)));
  if (takenDomain) errors[takenDomain === `${sub}.${BASE_DOMAIN}` ? 'subdomain' : 'extraDomains'] = `${takenDomain} belongs to another client.`;
  else if (badDomain && badDomain !== `${sub}.${BASE_DOMAIN}`) errors.extraDomains = `"${badDomain}" is not a valid domain.`;

  if (!form.full_name.trim()) errors.full_name = 'Enter the admin’s name.';

  const username = lower(form.username);
  if (!username) errors.username = 'Enter a username.';
  else if (username !== lower(editing?.username) && !USERNAME_RE.test(username)) errors.username = '3–30 characters: letters, numbers, dot, dash, underscore.';
  else if (others.some((r) => lower(r.username) === username)) errors.username = 'Username already taken.';

  const email = lower(form.email);
  if (!EMAIL_RE.test(email)) errors.email = 'Enter a valid email.';
  else if (others.some((r) => lower(r.email) === email)) errors.email = 'Email already used by another client.';

  if ((!editing || form.resetPassword) && (form.password.length < 8 || form.password.length > 200)) {
    errors.password = 'Password must be 8–200 characters.';
  }

  if (!isWholeNumber(form.max_users)) errors.max_users = 'Enter 0 or more.';
  if (!isWholeNumber(form.max_profiles)) errors.max_profiles = 'Enter 0 or more.';
  if (!form.allowed_pages.length) errors.allowed_pages = 'Select at least one page.';

  return errors;
};

export const buildPayload = (form, { editing = null } = {}) => {
  const payload = {
    full_name: form.full_name.trim(),
    username: form.username.trim().toLowerCase(),
    email: form.email.trim().toLowerCase(),
    blurasagatitle: form.title.trim(),
    blurasagadescription: form.description.trim(),
    domains: joinDomains(form),
    allowed_pages: form.allowed_pages,
    max_users: Number(form.max_users),
    max_profiles: Number(form.max_profiles),
  };
  if (form.logo.startsWith('data:')) payload.blurasagalogo = form.logo;
  if (!editing) {
    payload.role = 'admin';
    payload.password = form.password;
  } else if (form.resetPassword) {
    payload.password = form.password;
  }
  return payload;
};

export const usageRatio = (used, max) => {
  if (max == null) return 0;
  if (max <= 0) return used > 0 ? 1 : 0;
  return used / max;
};

/**
 * Shell commands that put one client online. Returns null unless every value
 * is strictly validated, so nothing unexpected can end up in a command.
 */
export const buildServerSteps = ({ domain, frontendPort, backendPort }) => {
  if (!isValidHostname(domain)) return null;
  const fp = Number(frontendPort);
  const bp = Number(backendPort);
  const validPort = (p) => Number.isInteger(p) && p >= 1 && p <= 65535;
  if (!validPort(fp) || !validPort(bp)) return null;
  const name = domain.split('.')[0];
  const site = `/etc/nginx/sites-available/client-${name}`;
  const app = '/data-migration/apps/blurasaga';
  return [
    {
      title: 'Start this client’s backend',
      command: `cd ${app}/backend && HOST=127.0.0.1 PORT=${bp} TENANT_FRONTEND_PORT=${fp} NODE_ENV=production pm2 start src/index.js --name ${name}-api && pm2 save`,
    },
    {
      title: 'Get the SSL certificate (DNS must already point to the server)',
      command: `sudo certbot certonly --webroot -w /var/www/certbot -d ${domain}`,
    },
    {
      title: 'Add the Nginx site (stops if the file already exists)',
      command: `test ! -e ${site} && sed -e 's/__DOMAIN__/${domain}/g' -e 's/__BACKEND_PORT__/${bp}/g' ${app}/nginx/client.conf.template | sudo tee ${site} >/dev/null && sudo ln -s ${site} /etc/nginx/sites-enabled/client-${name}`,
    },
    {
      title: 'Test and reload Nginx',
      command: 'sudo nginx -t && sudo systemctl reload nginx',
    },
  ];
};

const createdTime = (row) => Date.parse(row?.created_at) || 0;

/** Copy of the rows ordered by creation date. Rows without a date count as oldest. */
export const sortByCreated = (rows, newestFirst = true) =>
  [...rows].sort((a, b) => {
    const diff = createdTime(a) - createdTime(b) || (a.id || 0) - (b.id || 0);
    return newestFirst ? -diff : diff;
  });

/** { date: "12 Nov 2026", time: "02:30 pm" } in the viewer's time zone, or null. */
export const formatCreated = (value) => {
  const at = new Date(value || NaN);
  if (Number.isNaN(at.getTime())) return null;
  return {
    date: at.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
    time: at.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
  };
};
