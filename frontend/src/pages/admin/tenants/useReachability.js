import { useCallback, useEffect, useRef, useState } from 'react';
import { domainsOf, isValidHostname, splitDomains, BASE_DOMAIN } from './tenantUtils';

export const primaryDomainOf = (row) => {
  const domains = domainsOf(row);
  const { subdomain } = splitDomains(domains);
  const domain = subdomain ? `${subdomain}.${BASE_DOMAIN}` : domains[0];
  return isValidHostname(domain) ? domain : '';
};

/**
 * Asks, from this browser, whether https://<domain> answers. A cross-site request
 * cannot read the reply, so this proves DNS and certificate work, not that the
 * client's backend is healthy.
 */
const probe = async (domain) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    await fetch(`https://${domain}/`, { mode: 'no-cors', cache: 'no-store', credentials: 'omit', signal: controller.signal });
    return 'online';
  } catch {
    return 'offline';
  } finally {
    clearTimeout(timer);
  }
};

export const useReachability = (rows) => {
  const [results, setResults] = useState({});
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const check = useCallback(async (domain) => {
    if (!domain) return;
    setResults((r) => ({ ...r, [domain]: { state: 'checking' } }));
    const state = await probe(domain);
    if (mounted.current) setResults((r) => ({ ...r, [domain]: { state, at: new Date() } }));
  }, []);

  const checkAll = useCallback(() => {
    rows.map(primaryDomainOf).filter(Boolean).forEach(check);
  }, [rows, check]);

  useEffect(() => { checkAll(); }, [checkAll]);

  const statusOf = useCallback((row) => {
    const domain = primaryDomainOf(row);
    if (!domain) return { state: 'nodomain' };
    return results[domain] || { state: 'checking' };
  }, [results]);

  return { statusOf, check, checkAll };
};
