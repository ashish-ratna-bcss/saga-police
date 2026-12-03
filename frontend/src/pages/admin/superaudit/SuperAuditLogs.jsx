import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { format, isValid, subDays } from 'date-fns';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import {
  ChevronLeft, ChevronRight, Download, FilePen, Loader2, LogIn, RefreshCw, Search, Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import api from '../../../lib/api';
import { Button } from '../../../components/ui/button';
import { Input } from '../../../components/ui/input';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from '../../../components/ui/dropdown-menu';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../../components/ui/select';
import { cn } from '../../../lib/utils';
import { AuditDetailModal } from '../AuditChangeViewer';
import { CATEGORIES, describeLog, hasDetail, safeCell, toCsv } from './auditUtils';

const PAGE_SIZE = 25;
const RANGES = { all: 'Any time', 1: 'Today', 7: 'Last 7 days', 30: 'Last 30 days', custom: 'Custom dates' };
const ICONS = { signin: LogIn, change: FilePen, delete: Trash2, search: Search };
const TONES = {
  violet: 'bg-violet-500/10 text-violet-600',
  sky: 'bg-sky-500/10 text-sky-600',
  green: 'bg-emerald-500/10 text-emerald-600',
  amber: 'bg-amber-500/10 text-amber-600',
  red: 'bg-red-500/10 text-red-600',
};

const dateOf = (log) => {
  const d = new Date(log.timestamp);
  return isValid(d) ? d : null;
};
const userOf = (log) => log.user_name || log.user_email || 'Unknown user';
const clientOf = (log) => log.tenant_label || log.tenant_db || '';

const rangeParams = (range, custom) => {
  if (range === 'all') return {};
  if (range === 'custom') {
    return { ...(custom.start && { start_date: custom.start }), ...(custom.end && { end_date: custom.end }) };
  }
  return { start_date: format(subDays(new Date(), Number(range) - 1), 'yyyy-MM-dd') };
};

const SuperAuditLogs = () => {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [client, setClient] = useState('all');
  const [range, setRange] = useState('all');
  const [custom, setCustom] = useState({ start: '', end: '' });
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/audit', { params: rangeParams(range, custom) });
      setLogs(Array.isArray(res.data) ? res.data : []);
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to load audit logs');
    } finally {
      setLoading(false);
    }
  }, [range, custom]);

  useEffect(() => { load(); }, [load]);

  const described = useMemo(() => logs.filter(Boolean).map((log) => ({ log, info: describeLog(log) })), [logs]);
  const clients = useMemo(() => [...new Set(logs.map((l) => l && clientOf(l)).filter(Boolean))].sort(), [logs]);

  // Search and client apply first, so each category tab shows how many it would reveal.
  const scoped = useMemo(() => {
    const q = query.trim().toLowerCase();
    return described.filter(({ log, info }) => {
      if (client !== 'all' && clientOf(log) !== client) return false;
      if (!q) return true;
      return [userOf(log), log.user_email, clientOf(log), info.title, info.note, log.ip, log.device_label]
        .some((v) => String(v || '').toLowerCase().includes(q));
    });
  }, [described, query, client]);

  const counts = useMemo(() => {
    const out = { all: scoped.length };
    scoped.forEach(({ info }) => { out[info.category] = (out[info.category] || 0) + 1; });
    return out;
  }, [scoped]);

  const filtered = useMemo(
    () => (category === 'all' ? scoped : scoped.filter(({ info }) => info.category === category)),
    [scoped, category]
  );

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const shown = filtered.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);

  useEffect(() => { setPage(1); }, [query, client, category, range, custom]);

  const exportAs = (type) => {
    const records = filtered.map(({ log, info }) => ({
      Time: dateOf(log) ? format(dateOf(log), 'yyyy-MM-dd HH:mm:ss') : '',
      User: userOf(log),
      Client: clientOf(log),
      Activity: info.title,
      Details: info.note,
      Device: log.device_label || '',
      IP: log.ip || '',
    }));
    const name = `audit_logs_${format(new Date(), 'yyyy-MM-dd')}`;
    try {
      if (type === 'xlsx') {
        const safe = records.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, safeCell(v)])));
        const book = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(safe), 'Audit logs');
        XLSX.writeFile(book, `${name}.xlsx`);
      } else if (type === 'pdf') {
        const doc = new jsPDF({ orientation: 'landscape' });
        doc.text('Blura Saga — Audit logs (confidential)', 14, 14);
        autoTable(doc, { startY: 20, head: [Object.keys(records[0])], body: records.map(Object.values), styles: { fontSize: 8 } });
        doc.save(`${name}.pdf`);
      } else {
        const url = URL.createObjectURL(new Blob([toCsv(records)], { type: 'text/csv;charset=utf-8;' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = `${name}.csv`;
        link.click();
        URL.revokeObjectURL(url);
      }
    } catch {
      toast.error('Export failed');
    }
  };

  let lastDay = '';

  return (
    <section className="flex h-full min-h-[420px] flex-col">
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b px-4 py-3 lg:px-6">
        <div className="order-last flex w-full gap-1 overflow-x-auto text-sm sm:order-none sm:w-auto" role="group" aria-label="Filter by activity">
          {CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              aria-pressed={category === c.id}
              onClick={() => setCategory(c.id)}
              className={cn('shrink-0 rounded-full px-3 py-1.5 font-medium', category === c.id ? 'bg-foreground text-white' : 'text-muted-foreground hover:bg-muted')}
            >
              {c.label} <span className="tabular-nums opacity-70">{counts[c.id] || 0}</span>
            </button>
          ))}
        </div>
        <Button variant="outline" size="icon" className="ml-auto h-9 w-9" onClick={load} disabled={loading} aria-label="Refresh" title="Refresh">
          <RefreshCw className={cn('h-4 w-4', loading && 'animate-spin')} />
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="sm" className="h-9 gap-1.5" disabled={!filtered.length}>
              <Download className="h-4 w-4" /> Export
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => exportAs('csv')}>CSV</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => exportAs('xlsx')}>Excel</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => exportAs('pdf')}>PDF</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <div className="flex w-full flex-wrap items-center gap-2">
          <div className="relative min-w-[180px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search user, activity or IP" aria-label="Search audit logs" className="h-9 pl-9" />
          </div>
          <Select value={client} onValueChange={setClient}>
            <SelectTrigger className="h-9 w-44" aria-label="Client"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All clients</SelectItem>
              {clients.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={range} onValueChange={setRange}>
            <SelectTrigger className="h-9 w-36" aria-label="Date range"><SelectValue /></SelectTrigger>
            <SelectContent>
              {['all', '1', '7', '30', 'custom'].map((k) => <SelectItem key={k} value={k}>{RANGES[k]}</SelectItem>)}
            </SelectContent>
          </Select>
          {range === 'custom' && ['start', 'end'].map((k) => (
            <Input key={k} type="date" aria-label={`${k} date`} value={custom[k]} onChange={(e) => setCustom((c) => ({ ...c, [k]: e.target.value }))} className="h-9 w-36" />
          ))}
        </div>
      </div>

      <div key={current} className="min-h-0 flex-1 overflow-auto">
        {loading && !logs.length ? (
          <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
        ) : !shown.length ? (
          <p className="py-16 text-center text-sm text-muted-foreground">No activity matches these filters.</p>
        ) : (
          <table className="w-full table-fixed text-sm">
            <thead className="sticky top-0 z-10 bg-muted text-left text-[11px] uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="w-20 py-2 pl-4 pr-2 font-semibold sm:w-24 lg:pl-6">Time</th>
                <th className="hidden w-[22%] px-3 py-2 font-semibold md:table-cell">User</th>
                <th className="px-3 py-2 font-semibold">Activity</th>
                <th className="hidden w-[22%] px-3 py-2 font-semibold xl:table-cell">Device / IP</th>
                <th className="w-12 px-3 py-2"><span className="sr-only">Details</span></th>
              </tr>
            </thead>
            <tbody>
              {shown.map(({ log, info }, index) => {
                const date = dateOf(log);
                const day = date ? format(date, 'EEEE, d MMMM yyyy') : 'Unknown date';
                const newDay = day !== lastDay;
                lastDay = day;
                const Icon = ICONS[info.category] || FilePen;
                const open = hasDetail(log) ? () => setSelected(log) : undefined;
                return (
                  <React.Fragment key={`${log.tenant_db}-${log.id || index}`}>
                    {newDay && (
                      <tr className="border-b bg-muted/40">
                        <td colSpan={5} className="px-4 lg:px-6 py-1.5 text-xs font-semibold text-muted-foreground">{day}</td>
                      </tr>
                    )}
                    <tr className={cn('border-b last:border-0', open && 'cursor-pointer hover:bg-accent')} onClick={open}>
                      <td className="py-2 pl-4 pr-2 text-xs tabular-nums text-muted-foreground lg:pl-6">{date ? format(date, 'HH:mm:ss') : '—'}</td>
                      <td className="hidden px-3 py-2 md:table-cell">
                        <p className="truncate font-medium leading-tight">{userOf(log)}</p>
                        {clientOf(log) && clientOf(log) !== userOf(log) && <p className="truncate text-[11px] text-muted-foreground">{clientOf(log)}</p>}
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-2.5">
                          <span className={cn('flex h-7 w-7 shrink-0 items-center justify-center rounded-lg', TONES[info.tone])}><Icon className="h-3.5 w-3.5" /></span>
                          <div className="min-w-0">
                            <p className="truncate" title={`${info.title}${info.note ? ` · ${info.note}` : ''}`}>
                              <span className="font-medium">{info.title}</span>
                              {info.note && <span className="text-muted-foreground"> · {info.note}</span>}
                            </p>
                            <p className="truncate text-[11px] text-muted-foreground md:hidden">{userOf(log)}</p>
                          </div>
                        </div>
                      </td>
                      <td className="hidden truncate px-3 py-2 text-xs text-muted-foreground xl:table-cell">{[log.device_label, log.ip].filter(Boolean).join(' · ') || '—'}</td>
                      <td className="px-3 py-2">
                        {open && (
                          <button type="button" onClick={(e) => { e.stopPropagation(); open(); }} className="rounded-md p-1 text-muted-foreground hover:text-primary" aria-label={`View details: ${info.title}`}>
                            <ChevronRight className="h-4 w-4" />
                          </button>
                        )}
                      </td>
                    </tr>
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      <div className="flex shrink-0 items-center justify-between gap-3 border-t px-4 py-2 lg:px-6 text-xs text-muted-foreground">
        <span>
          {filtered.length ? `${(current - 1) * PAGE_SIZE + 1}–${(current - 1) * PAGE_SIZE + shown.length} of ${filtered.length}` : '0 records'}
        </span>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="icon" className="h-8 w-8" disabled={current <= 1} onClick={() => setPage(current - 1)} aria-label="Previous page"><ChevronLeft className="h-4 w-4" /></Button>
          <span className="tabular-nums">Page {current} of {pages}</span>
          <Button variant="outline" size="icon" className="h-8 w-8" disabled={current >= pages} onClick={() => setPage(current + 1)} aria-label="Next page"><ChevronRight className="h-4 w-4" /></Button>
        </div>
      </div>

      <AuditDetailModal log={selected} isOpen={Boolean(selected)} onClose={() => setSelected(null)} />
    </section>
  );
};

export default SuperAuditLogs;
