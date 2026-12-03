import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle, ArrowDown, ArrowUp, Building2, CheckCircle2, ExternalLink, Loader2, Pencil, Plus, RefreshCw, Search, Trash2, Users,
} from 'lucide-react';
import { toast } from 'sonner';
import api from '../../../lib/api';
import { resolvePublicAssetUrl } from '../../../lib/publicAssetUrl';
import { Button } from '../../../components/ui/button';
import { Input } from '../../../components/ui/input';
import { cn } from '../../../lib/utils';
import StatusBadge from './StatusBadge';
import TenantFormDialog from './TenantFormDialog';
import TenantSetupDialog from './TenantSetupDialog';
import DeleteTenantDialog from './DeleteTenantDialog';
import { primaryDomainOf, useReachability } from './useReachability';
import { formatCreated, sortByCreated, usageRatio } from './tenantUtils';

const nearLimit = (row) =>
  usageRatio(row.users_count || 0, row.max_users) >= 0.8 ||
  usageRatio(row.profiles_count || 0, row.max_profiles) >= 0.8;

const Usage = ({ label, used, max }) => {
  const ratio = usageRatio(used, max);
  return (
    <div className="flex items-center gap-3 text-xs">
      <span className="w-14 text-muted-foreground">{label}</span>
      <div className="h-1.5 min-w-[32px] max-w-[200px] flex-1 overflow-hidden rounded-full bg-muted">
        <div
          className={cn('h-full rounded-full', ratio >= 1 ? 'bg-red-500' : ratio >= 0.8 ? 'bg-amber-500' : 'bg-foreground')}
          style={{ width: `${Math.min(100, ratio * 100)}%` }}
        />
      </div>
      <span className="w-12 text-right font-medium tabular-nums">{used}/{max ?? '∞'}</span>
    </div>
  );
};

const TONES = {
  navy: 'text-foreground',
  green: 'text-emerald-600',
  amber: 'text-amber-600',
  red: 'text-primary',
};

const Stat = ({ label, value, note, Icon, tone }) => (
  <div className="flex min-w-0 items-center gap-3 border-b border-r px-4 py-3 lg:border-b-0 lg:px-6 lg:py-4 lg:last:border-r-0">
    <Icon className={cn('hidden h-6 w-6 shrink-0 sm:block', TONES[tone])} />
    <p className={cn('text-3xl font-semibold tabular-nums leading-none', TONES[tone])}>{value}</p>
    <div className="min-w-0 leading-tight">
      <p className="truncate text-sm font-medium">{label}</p>
      <p className="hidden truncate text-[11px] text-muted-foreground sm:block">{note}</p>
    </div>
  </div>
);

const ClientRow = ({ row, state, onStatus, onEdit, onDelete }) => {
  const domain = primaryDomainOf(row);
  const name = row.blurasagatitle || row.username;
  const admin = row.full_name || row.name || row.username;
  const created = formatCreated(row.created_at);
  return (
    <tr className="border-b hover:bg-accent">
      <td className="py-3 pl-4 pr-3 lg:pl-6">
        <div className="flex items-center gap-3">
          <img src={resolvePublicAssetUrl(row.blurasagalogo)} alt="" className="h-10 w-10 shrink-0 object-contain" />
          <div className="min-w-0">
            <button type="button" onClick={onEdit} className="block max-w-full truncate text-left font-semibold hover:text-primary" title={name}>{name}</button>
            {domain ? (
              <a href={`https://${domain}/`} target="_blank" rel="noreferrer" className="inline-flex max-w-full items-center gap-1 text-xs text-muted-foreground hover:text-primary">
                <span className="truncate">{domain}</span> <ExternalLink className="h-3 w-3 shrink-0" />
              </a>
            ) : (
              <p className="text-xs text-muted-foreground">No web address</p>
            )}
            {/* On phones the status column is folded in here. */}
            <div className="mt-1 sm:hidden"><StatusBadge state={state} onClick={onStatus} /></div>
            {created && <p className="mt-0.5 text-[11px] text-muted-foreground lg:hidden">Created {created.date}</p>}
          </div>
        </div>
      </td>
      <td className="hidden px-3 py-3 sm:table-cell"><StatusBadge detailed state={state} onClick={onStatus} /></td>
      <td className="hidden px-3 py-3 xl:table-cell">
        <p className="truncate font-medium">{admin}</p>
        <p className="truncate text-xs text-muted-foreground">{row.email}</p>
      </td>
      <td className="hidden px-3 py-3 lg:table-cell">
        <p className="whitespace-nowrap font-medium tabular-nums">{created?.date || '—'}</p>
        <p className="text-xs text-muted-foreground">{created?.time}</p>
      </td>
      <td className="hidden space-y-1.5 px-3 py-3 md:table-cell">
        <Usage label="Users" used={row.users_count || 0} max={row.max_users} />
        <Usage label="Profiles" used={row.profiles_count || 0} max={row.max_profiles} />
      </td>
      <td className="py-3 pl-3 pr-3 lg:pr-6">
        <div className="flex justify-end gap-1">
          <Button variant="ghost" size="sm" className="h-8 gap-1.5 text-xs" onClick={onEdit} aria-label={`Edit ${name}`}>
            <Pencil className="h-3.5 w-3.5" /> <span className="hidden sm:inline">Edit</span>
          </Button>
          <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:bg-primary/10 hover:text-primary" onClick={onDelete} aria-label={`Delete ${name}`}>
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </td>
    </tr>
  );
};

const TenantsConsole = () => {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [query, setQuery] = useState('');
  const [attentionOnly, setAttentionOnly] = useState(false);
  const [newestFirst, setNewestFirst] = useState(true);
  const [formFor, setFormFor] = useState(null); // { editing } while the form is open
  const [setupId, setSetupId] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const { statusOf, check, checkAll } = useReachability(rows);

  const load = useCallback(async () => {
    try {
      const res = await api.get('/dashboard/overview');
      setRows(Array.isArray(res.data?.admins) ? res.data.admins : []);
      setLoadError('');
    } catch (error) {
      const message = error.response?.data?.error || error.response?.data?.message || 'Failed to load clients';
      setLoadError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const needsAttention = useCallback(
    (row) => ['offline', 'nodomain'].includes(statusOf(row).state) || nearLimit(row),
    [statusOf]
  );

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sortByCreated(rows, newestFirst).filter((row) => {
      if (attentionOnly && !needsAttention(row)) return false;
      if (!q) return true;
      return [row.blurasagatitle, row.name, row.username, row.email, primaryDomainOf(row)]
        .some((v) => String(v || '').toLowerCase().includes(q));
    });
  }, [rows, query, attentionOnly, needsAttention, newestFirst]);

  const setupTenant = rows.find((r) => r.id === setupId);
  const countState = (state) => rows.filter((r) => statusOf(r).state === state).length;
  const total = (key) => rows.reduce((sum, r) => sum + (r[key] || 0), 0);

  const onSaved = async ({ user: saved, created }) => {
    setFormFor(null);
    await load();
    if (created && saved?.id) setSetupId(saved.id);
  };

  return (
    <div className="flex min-h-full w-full flex-col">
      <div className="grid grid-cols-2 lg:grid-cols-4 lg:border-b">
        <Stat Icon={Building2} tone="navy" label="Clients" value={rows.length} note="Organisations on the platform" />
        <Stat Icon={CheckCircle2} tone="green" label="Online" value={countState('online')} note={countState('checking') ? 'Checking websites…' : 'Websites answering now'} />
        <Stat Icon={AlertTriangle} tone="amber" label="Needs attention" value={rows.filter(needsAttention).length} note="Offline, no address or near a limit" />
        <Stat Icon={Users} tone="red" label="Client users" value={total('users_count')} note={`${total('profiles_count')} monitored profiles`} />
      </div>

      <div className="flex flex-wrap items-center gap-2 border-b px-4 py-3 lg:px-6">
        <div className="flex gap-1 text-sm" role="group" aria-label="Filter clients">
          {[
            { label: 'All', count: rows.length, value: false },
            { label: 'Needs attention', count: rows.filter(needsAttention).length, value: true },
          ].map((f) => (
            <button
              key={f.label}
              type="button"
              aria-pressed={attentionOnly === f.value}
              onClick={() => setAttentionOnly(f.value)}
              className={cn('rounded-full px-3 py-1.5 font-medium', attentionOnly === f.value ? 'bg-foreground text-white' : 'text-muted-foreground hover:bg-muted')}
            >
              {f.label} <span className="tabular-nums opacity-70">{f.count}</span>
            </button>
          ))}
        </div>
        <div className="relative order-last w-full sm:order-none sm:ml-auto sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search name, address or email" aria-label="Search clients" className="h-9 pl-9" />
        </div>
        <Button variant="ghost" size="icon" className="ml-auto h-9 w-9 sm:ml-0" onClick={() => { load(); checkAll(); }} aria-label="Refresh" title="Refresh">
          <RefreshCw className="h-4 w-4" />
        </Button>
        <Button size="sm" className="h-9 gap-1.5" onClick={() => setFormFor({ editing: null })} disabled={loading || Boolean(loadError)}>
          <Plus className="h-4 w-4" /> Add client
        </Button>
      </div>

      {loading ? (
        <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
      ) : loadError ? (
        <div className="space-y-3 py-12 text-center text-sm">
          <p className="text-red-600">{loadError}</p>
          <Button size="sm" variant="outline" onClick={load}>Try again</Button>
        </div>
      ) : visible.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-14 text-sm text-muted-foreground">
          <Building2 className="h-8 w-8" />
          {rows.length === 0 ? 'No clients yet. Use “Add client” to create the first one.' : 'No client matches this view.'}
        </div>
      ) : (
        <table className="w-full table-fixed text-sm">
          <thead className="border-b bg-muted/60 text-left text-[11px] uppercase tracking-wider text-muted-foreground">
            <tr>
              <th className="py-2.5 pl-4 pr-3 font-semibold lg:pl-6">Client</th>
              <th className="hidden w-44 px-3 py-2.5 font-semibold sm:table-cell">Status</th>
              <th className="hidden w-[18%] px-3 py-2.5 font-semibold xl:table-cell">Administrator</th>
              <th className="hidden w-32 px-3 py-2.5 font-semibold lg:table-cell" aria-sort={newestFirst ? 'descending' : 'ascending'}>
                <button
                  type="button"
                  onClick={() => setNewestFirst((v) => !v)}
                  className="inline-flex items-center gap-1 font-semibold uppercase tracking-wider hover:text-foreground"
                  title={newestFirst ? 'Newest first. Click for oldest first.' : 'Oldest first. Click for newest first.'}
                >
                  Created {newestFirst ? <ArrowDown className="h-3 w-3" /> : <ArrowUp className="h-3 w-3" />}
                </button>
              </th>
              <th className="hidden w-[21%] px-3 py-2.5 font-semibold md:table-cell">Usage</th>
              <th className="w-24 py-2.5 pr-3 text-right font-semibold sm:w-32 lg:pr-6">Actions</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((row) => (
              <ClientRow
                key={row.id}
                row={row}
                state={statusOf(row).state}
                onStatus={() => setSetupId(row.id)}
                onEdit={() => setFormFor({ editing: row })}
                onDelete={() => setDeleting(row)}
              />
            ))}
          </tbody>
        </table>
      )}

      {formFor && (
        <TenantFormDialog
          key={formFor.editing?.id || 'new'}
          open
          editing={formFor.editing}
          rows={rows}
          onClose={() => setFormFor(null)}
          onSaved={onSaved}
        />
      )}
      {setupTenant && (
        <TenantSetupDialog
          tenant={setupTenant}
          status={statusOf(setupTenant)}
          onCheck={check}
          onEdit={() => { setSetupId(null); setFormFor({ editing: setupTenant }); }}
          onClose={() => setSetupId(null)}
        />
      )}
      {deleting && (
        <DeleteTenantDialog
          tenant={deleting}
          onClose={() => setDeleting(null)}
          onDeleted={() => { setDeleting(null); load(); }}
        />
      )}
    </div>
  );
};

export default TenantsConsole;
