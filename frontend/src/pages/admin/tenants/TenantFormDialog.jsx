import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Building2, Copy, ExternalLink, Eye, EyeOff, KeyRound, Loader2, SlidersHorizontal, Upload, Wand2 } from 'lucide-react';
import { toast } from 'sonner';
import api from '../../../lib/api';
import { resolvePublicAssetUrl } from '../../../lib/publicAssetUrl';
import { Button } from '../../../components/ui/button';
import { Input } from '../../../components/ui/input';
import { Label } from '../../../components/ui/label';
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle,
} from '../../../components/ui/dialog';
import { cn } from '../../../lib/utils';
import { useAuth } from '../../../context/auth.context';
import { buildPreview, previewChannelName } from '../../preview/previewChannel';
import { copyText } from './copyText';
import {
  BASE_DOMAIN, buildPayload, domainsOf, generatePassword, slugify, splitDomains, validateClient,
} from './tenantUtils';

const LOGO_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
const REQUIRED = ['title', 'subdomain', 'description', 'extraDomains', 'full_name', 'username', 'email', 'password', 'max_users', 'max_profiles', 'allowed_pages'];

const initialForm = (editing) => {
  if (!editing) {
    return {
      title: '', description: '', logo: '', subdomain: '', extraDomains: '',
      full_name: '', username: '', email: '', password: generatePassword(), resetPassword: false,
      max_users: '10', max_profiles: '50', allowed_pages: [],
    };
  }
  return {
    title: editing.blurasagatitle || '',
    description: editing.blurasagadescription || '',
    logo: editing.has_logo ? editing.blurasagalogo : '',
    ...splitDomains(domainsOf(editing)),
    full_name: editing.full_name || editing.name || '',
    username: editing.username || '',
    email: editing.email || '',
    password: '',
    resetPassword: false,
    max_users: String(editing.max_users ?? 10),
    max_profiles: String(editing.max_profiles ?? 50),
    allowed_pages: editing.allowed_pages || [],
  };
};

const Field = ({ id, label, error, hint, children }) => (
  <div className="min-w-0 space-y-1">
    <Label htmlFor={id} className="text-xs">{label}</Label>
    {children}
    {error ? (
      <p className="text-[11px] text-red-600" role="alert">{error}</p>
    ) : hint ? (
      <p className="truncate text-[11px] text-muted-foreground" title={hint}>{hint}</p>
    ) : null}
  </div>
);

const Panel = ({ title, Icon, action, children, className }) => (
  <section className={cn('min-w-0 px-5 py-4', className)}>
    <div className="mb-3 flex items-center justify-between gap-2">
      <h3 className="flex items-center gap-2 text-sm font-semibold">
        <Icon className="h-4 w-4 text-primary" /> {title}
      </h3>
      {action}
    </div>
    {children}
  </section>
);

const TenantFormDialog = ({ open, editing, rows, onClose, onSaved }) => {
  const [form, setForm] = useState(() => initialForm(editing));
  const [touched, setTouched] = useState({});
  const [saving, setSaving] = useState(false);
  const [pages, setPages] = useState([]);
  const [showPassword, setShowPassword] = useState(false);
  const [dragging, setDragging] = useState(false);

  // The dialog is remounted for every client, so this runs once per opening.
  useEffect(() => {
    api.get('/pages', { params: { for: 'admin' } })
      .then((res) => {
        const list = Array.isArray(res.data?.pages) ? res.data.pages : [];
        setPages(list);
        if (!editing) setForm((f) => ({ ...f, allowed_pages: list.map((p) => p.path) }));
      })
      .catch(() => toast.error('Failed to load page list'));
  }, [editing]);

  // Preview tab: receives branding and page access (no login details) on every change.
  const { user } = useAuth();
  const previewId = useRef(`${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`);
  const channel = useRef(null);
  const previewData = useRef(null);
  previewData.current = buildPreview(form, {
    pages,
    baseDomain: BASE_DOMAIN,
    // A new client starts with the creator's theme.
    themeColor: (editing || user)?.theme_color || null,
  });

  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return undefined;
    const link = new BroadcastChannel(previewChannelName(previewId.current));
    link.onmessage = ({ data }) => {
      if (data?.type === 'ready') link.postMessage({ type: 'state', data: previewData.current });
    };
    channel.current = link;
    return () => {
      link.postMessage({ type: 'closed' });
      link.close();
      channel.current = null;
    };
  }, []);

  useEffect(() => {
    channel.current?.postMessage({ type: 'state', data: previewData.current });
  }, [form, pages]);

  const openPreview = () => {
    if (typeof BroadcastChannel === 'undefined') {
      toast.error('This browser cannot show a live preview.');
      return;
    }
    // A named window, so pressing Preview again returns to the same tab.
    window.open(`/client-preview?id=${previewId.current}`, `preview-${previewId.current}`)?.focus();
  };

  const errors = useMemo(() => validateClient(form, { rows, editing }), [form, rows, editing]);
  const shown = (name) => (touched[name] ? errors[name] : undefined);
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const bind = (name) => ({
    id: name,
    value: form[name],
    onChange: (e) => set({ [name]: e.target.value }),
    onBlur: () => setTouched((t) => ({ ...t, [name]: true })),
    'aria-invalid': Boolean(shown(name)),
    className: cn('h-9', shown(name) && 'border-red-500'),
  });

  // Until the user types their own, subdomain and username follow the client name.
  const setTitle = (title) => {
    setForm((f) => {
      const next = { ...f, title };
      if (!editing) {
        const was = slugify(f.title);
        if (f.subdomain === was) next.subdomain = slugify(title);
        if (f.username === was) next.username = slugify(title);
      }
      return next;
    });
  };

  const save = async (e) => {
    e.preventDefault();
    const bad = REQUIRED.filter((f) => errors[f]);
    if (bad.length) {
      setTouched(Object.fromEntries(REQUIRED.map((f) => [f, true])));
      document.getElementById(bad[0])?.focus();
      toast.error(errors[bad[0]]);
      return;
    }
    setSaving(true);
    try {
      const payload = buildPayload(form, { editing });
      const res = editing
        ? await api.put(`/users/${editing.id}`, payload)
        : await api.post('/users', payload);
      toast.success(editing ? 'Client updated' : 'Client account and database created');
      onSaved({ user: res.data?.user, created: !editing });
    } catch (error) {
      toast.error(error.response?.data?.message || 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const readLogo = (file) => {
    if (!file) return;
    if (!LOGO_TYPES.includes(file.type)) {
      toast.error('Logo must be PNG, JPEG, WebP or GIF');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Logo must be smaller than 5 MB');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => set({ logo: reader.result });
    reader.onerror = () => toast.error('Could not read that file');
    reader.readAsDataURL(file);
  };

  const primaryDomain = form.subdomain ? `${form.subdomain.trim().toLowerCase()}.${BASE_DOMAIN}` : '';
  const allSelected = pages.length > 0 && pages.every((p) => form.allowed_pages.includes(p.path));

  return (
    <Dialog open={open} onOpenChange={(v) => !v && !saving && onClose()}>
      <DialogContent className="flex h-[94vh] w-[96vw] max-w-none flex-col gap-0 overflow-hidden p-0 sm:h-[85vh] sm:w-[85vw] sm:max-w-[85vw]">
        <div className="flex shrink-0 items-center justify-between gap-3 border-b py-3 pl-5 pr-14">
          <DialogHeader className="min-w-0 space-y-0.5 text-left">
            <DialogTitle className="text-lg">{editing ? `Edit ${editing.blurasagatitle || editing.username}` : 'Add client'}</DialogTitle>
            <DialogDescription className="text-xs">{primaryDomain ? `https://${primaryDomain}` : editing ? 'Change anything and save.' : 'Fill in the client and its admin login.'}</DialogDescription>
          </DialogHeader>
          <Button type="button" variant="outline" size="sm" className="shrink-0 gap-1.5" onClick={openPreview} title="Open a live preview in a new tab">
            <Eye className="h-4 w-4" /> Preview <ExternalLink className="h-3 w-3 opacity-60" />
          </Button>
        </div>

        <form className="flex min-h-0 flex-1 flex-col" noValidate onSubmit={save}>
          <div className="min-h-0 flex-1 overflow-y-auto">
            <div className="flex min-h-full flex-col">
              <div className="grid divide-y border-b lg:grid-cols-3 lg:divide-x lg:divide-y-0">
                <Panel title="Client" Icon={Building2}>
                  <div className="space-y-2.5">
                    <div className="flex items-end gap-3">
                      <label
                        htmlFor="logo-file"
                        title="Click or drop an image to set the logo (PNG, JPEG, WebP or GIF, up to 5 MB)"
                        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
                        onDragLeave={() => setDragging(false)}
                        onDrop={(e) => { e.preventDefault(); setDragging(false); readLogo(e.dataTransfer.files?.[0]); }}
                        className={cn(
                          'group relative flex h-[58px] w-[58px] shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-lg border-2 border-dashed bg-background hover:border-primary',
                          dragging && 'border-primary bg-primary/10'
                        )}
                      >
                        {form.logo
                          ? <img src={resolvePublicAssetUrl(form.logo)} alt="Logo preview" className="h-full w-full object-contain" />
                          : <span className="text-[10px] text-muted-foreground">Logo</span>}
                        <span className="absolute inset-0 hidden items-center justify-center bg-black/55 text-white group-hover:flex"><Upload className="h-4 w-4" /></span>
                        <input id="logo-file" type="file" accept={LOGO_TYPES.join(',')} className="sr-only" onChange={(e) => { readLogo(e.target.files?.[0]); e.target.value = ''; }} />
                      </label>
                      <div className="min-w-0 flex-1">
                        <Field id="title" label="Client name" error={shown('title')}>
                          <Input {...bind('title')} autoFocus placeholder="Enter client name" onChange={(e) => setTitle(e.target.value)} />
                        </Field>
                      </div>
                    </div>
                    <Field id="subdomain" label="Web address" error={shown('subdomain')} hint="The client signs in at this address.">
                      <div className="flex items-stretch">
                        <Input {...bind('subdomain')} placeholder="client-name" className={cn('h-9 min-w-0 rounded-r-none', shown('subdomain') && 'border-red-500')} onChange={(e) => set({ subdomain: e.target.value.toLowerCase() })} />
                        <span className="flex items-center rounded-r-md border border-l-0 bg-muted px-2.5 text-xs text-muted-foreground">.{BASE_DOMAIN}</span>
                      </div>
                    </Field>
                    {/* Other domains is only shown to clients that already have some; it shares the row to keep the form short. */}
                    {(() => {
                      const hasExtras = Boolean(editing && splitDomains(domainsOf(editing)).extraDomains);
                      return (
                        <div className={cn('grid gap-2.5', hasExtras && 'grid-cols-2')}>
                          <Field id="description" label="Tagline" error={shown('description')}>
                            <Input {...bind('description')} placeholder="Enter tagline" />
                          </Field>
                          {hasExtras && (
                            <Field id="extraDomains" label="Other domains" error={shown('extraDomains')}>
                              <Input {...bind('extraDomains')} />
                            </Field>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                </Panel>

                <Panel title="Admin login" Icon={KeyRound}>
                  <div className="space-y-2.5">
                    <div className="grid grid-cols-2 gap-2.5">
                      <Field id="full_name" label="Full name" error={shown('full_name')}>
                        <Input {...bind('full_name')} placeholder="Enter full name" autoComplete="off" />
                      </Field>
                      <Field id="username" label="Username" error={shown('username')}>
                        <Input {...bind('username')} placeholder="Enter username" autoComplete="off" />
                      </Field>
                    </div>
                    <Field id="email" label="Email" error={shown('email')}>
                      <Input {...bind('email')} type="email" placeholder="Enter email address" autoComplete="off" />
                    </Field>
                    {editing && !form.resetPassword ? (
                      <div className="space-y-1">
                        <Label className="text-xs">Password</Label>
                        <Button type="button" variant="outline" className="h-9 w-full text-xs" onClick={() => set({ resetPassword: true, password: generatePassword() })}>
                          Set a new password
                        </Button>
                      </div>
                    ) : (
                      <Field id="password" label={editing ? 'New password' : 'Password'} error={shown('password')} hint="Copy it before saving.">
                        <div className="flex gap-1.5">
                          <Input {...bind('password')} type={showPassword ? 'text' : 'password'} autoComplete="new-password" className="h-9 min-w-0 font-mono text-xs" />
                          <Button type="button" variant="outline" size="icon" className="h-9 w-9 shrink-0" onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? 'Hide password' : 'Show password'}>
                            {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                          </Button>
                          <Button type="button" variant="outline" size="icon" className="h-9 w-9 shrink-0" onClick={() => copyText(form.password, 'Password')} aria-label="Copy password">
                            <Copy className="h-4 w-4" />
                          </Button>
                          <Button type="button" variant="outline" size="icon" className="h-9 w-9 shrink-0" onClick={() => set({ password: generatePassword() })} aria-label="Generate another password">
                            <Wand2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </Field>
                    )}
                  </div>
                </Panel>

                <Panel title="Limits" Icon={SlidersHorizontal}>
                  <div className="space-y-2.5">
                    {[
                      { id: 'max_users', label: 'Maximum users', presets: [10, 25, 50, 100], used: editing?.users_count || 0 },
                      { id: 'max_profiles', label: 'Maximum monitored profiles', presets: [50, 100, 250, 500], used: editing?.profiles_count || 0 },
                    ].map((q) => (
                      <Field key={q.id} id={q.id} label={editing ? `${q.label} (${q.used} in use)` : q.label} error={shown(q.id)}>
                        <Input {...bind(q.id)} inputMode="numeric" />
                        <div className="flex gap-1.5 pt-0.5">
                          {q.presets.map((n) => (
                            <button
                              key={n}
                              type="button"
                              onClick={() => set({ [q.id]: String(n) })}
                              className={cn('flex-1 rounded-md border py-1 text-xs tabular-nums', form[q.id] === String(n) ? 'border-primary bg-primary/10 font-semibold' : 'text-muted-foreground hover:bg-muted')}
                            >
                              {n}
                            </button>
                          ))}
                        </div>
                      </Field>
                    ))}
                  </div>
                </Panel>
              </div>

              <Panel
                className="flex-1"
                title={`Page access (${form.allowed_pages.length}/${pages.length})`}
                Icon={SlidersHorizontal}
                action={(
                  <Button type="button" variant="ghost" size="sm" className="h-7 text-xs" onClick={() => set({ allowed_pages: allSelected ? [] : pages.map((p) => p.path) })}>
                    {allSelected ? 'Clear all' : 'Select all'}
                  </Button>
                )}
              >
                <div id="allowed_pages" tabIndex={-1} className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 lg:grid-cols-6">
                  {pages.map((p) => {
                    const selected = form.allowed_pages.includes(p.path);
                    return (
                      <label key={p.path} className={cn('flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-muted', selected ? 'font-medium' : 'text-muted-foreground')}>
                        <input
                          type="checkbox"
                          className="h-4 w-4 accent-[#a91e30]"
                          checked={selected}
                          onChange={() => set({
                            allowed_pages: selected
                              ? form.allowed_pages.filter((x) => x !== p.path)
                              : [...form.allowed_pages, p.path],
                          })}
                        />
                        <span className="truncate">{p.name}</span>
                      </label>
                    );
                  })}
                </div>
                {shown('allowed_pages') && <p className="mt-2 text-[11px] text-red-600" role="alert">{errors.allowed_pages}</p>}
              </Panel>
            </div>
          </div>

          <div className="flex shrink-0 items-center justify-between gap-2 border-t px-5 py-2.5">
            <p className={cn('truncate text-xs text-muted-foreground', !saving && 'invisible sm:visible')}>
              {saving && !editing ? 'Creating the database, please wait…' : 'The client admin chooses platforms and keywords at first sign-in.'}
            </p>
            <div className="flex shrink-0 gap-2">
              <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
              <Button type="submit" disabled={saving || pages.length === 0}>
                {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {editing ? 'Save changes' : 'Create client'}
              </Button>
            </div>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default TenantFormDialog;
