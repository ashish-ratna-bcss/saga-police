import React, { useState } from 'react';
import {
  Check, Circle, Copy, ExternalLink, Loader2, RefreshCw, Terminal, X,
} from 'lucide-react';
import { Button } from '../../../components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../../../components/ui/dialog';
import { cn } from '../../../lib/utils';
import { resolvePublicAssetUrl } from '../../../lib/publicAssetUrl';
import { copyText } from './copyText';
import StatusBadge from './StatusBadge';
import { primaryDomainOf } from './useReachability';
import { backendPortFor, buildServerSteps } from './tenantUtils';

const TONES = {
  done: { Icon: Check, bar: 'bg-emerald-500', dot: 'bg-emerald-500 text-white' },
  failed: { Icon: X, bar: 'bg-red-500', dot: 'bg-red-500 text-white' },
  running: { Icon: Loader2, bar: 'bg-sky-500', dot: 'bg-sky-500 text-white', spin: true },
  waiting: { Icon: Circle, bar: 'bg-border', dot: 'bg-muted text-muted-foreground' },
};

const Stage = ({ tone, title, detail }) => {
  const { Icon, bar, dot, spin } = TONES[tone];
  return (
    <li className="min-w-0" data-tone={tone}>
      <div className={cn('h-1 rounded-full', bar)} />
      <div className="mt-3 flex items-start gap-2.5">
        <span className={cn('flex h-6 w-6 shrink-0 items-center justify-center rounded-full', dot)}>
          <Icon className={cn('h-3.5 w-3.5', spin && 'animate-spin')} />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-semibold leading-6">{title}</p>
          <p className="truncate text-xs text-muted-foreground" title={detail}>{detail}</p>
        </div>
      </div>
    </li>
  );
};

/** One command at a time: steps on the left, the selected command on the right. */
const Commands = ({ steps }) => {
  const [index, setIndex] = useState(0);
  const step = steps[index];
  return (
    <div className="grid min-h-0 flex-1 md:grid-cols-[minmax(220px,30%)_1fr]">
      <ol className="border-b py-2 md:border-b-0 md:border-r">
        {steps.map((s, i) => (
          <li key={s.title}>
            <button
              type="button"
              aria-current={i === index ? 'step' : undefined}
              onClick={() => setIndex(i)}
              className={cn(
                'flex w-full items-center gap-3 border-l-[3px] px-5 py-3 text-left text-sm',
                i === index ? 'border-primary bg-primary/5 font-semibold text-primary' : 'border-transparent text-muted-foreground hover:bg-muted'
              )}
            >
              <span className="w-4 shrink-0 tabular-nums">{i + 1}</span>
              <span>{s.title}</span>
            </button>
          </li>
        ))}
      </ol>
      <div className="flex min-w-0 flex-col gap-3 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-muted-foreground">Step {index + 1} of {steps.length} · run on the server</p>
          <Button size="sm" className="h-8 gap-1.5" onClick={() => copyText(step.command, 'Command')}>
            <Copy className="h-3.5 w-3.5" /> Copy command
          </Button>
        </div>
        <pre className="whitespace-pre-wrap break-all rounded-lg bg-slate-900 p-4 font-mono text-[13px] leading-6 text-slate-100">{step.command}</pre>
        <div className="flex justify-between">
          <Button size="sm" variant="ghost" onClick={() => setIndex(index - 1)} disabled={index === 0}>Previous</Button>
          <Button size="sm" variant="outline" onClick={() => setIndex(index + 1)} disabled={index === steps.length - 1}>Next step</Button>
        </div>
      </div>
    </div>
  );
};

const TenantSetupDialog = ({ tenant, status, onCheck, onEdit, onClose }) => {
  // null = decide from the status: commands only when the site is not answering.
  const [chosen, setChosen] = useState(null);
  const name = tenant.blurasagatitle || tenant.username;
  const domain = primaryDomainOf(tenant);
  const backendPort = backendPortFor(tenant.port);
  const steps = buildServerSteps({ domain, frontendPort: tenant.port, backendPort });
  const online = status.state === 'online';
  const offline = status.state === 'offline';
  const showCommands = Boolean(domain) && (chosen ?? offline);

  const website = !domain ? { tone: 'waiting', detail: 'Needs a web address' }
    : online ? { tone: 'done', detail: 'Answering over HTTPS' }
      : offline ? { tone: 'failed', detail: 'No answer' }
        : { tone: 'running', detail: 'Checking…' };

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="flex h-[94vh] w-[96vw] max-w-none flex-col gap-0 overflow-hidden p-0 sm:h-[85vh] sm:w-[85vw] sm:max-w-[85vw]">
        <div className="flex flex-wrap items-center gap-3 border-b py-4 pl-6 pr-14">
          <img src={resolvePublicAssetUrl(tenant.blurasagalogo)} alt="" className="h-10 w-10 object-contain" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <DialogTitle>{name}</DialogTitle>
              <StatusBadge state={status.state} onClick={() => onCheck(domain)} />
            </div>
            <DialogDescription className="truncate text-xs">{domain || 'No web address yet'}</DialogDescription>
          </div>
          {domain && (
            <Button size="sm" variant="outline" className="gap-1.5" onClick={() => onCheck(domain)} disabled={status.state === 'checking'}>
              <RefreshCw className="h-3.5 w-3.5" /> Check again
            </Button>
          )}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="flex min-h-full flex-col">
            <ol className="grid grid-cols-2 gap-x-3 gap-y-4 border-b px-6 py-5 lg:grid-cols-4" aria-label="Setup progress">
              <Stage tone="done" title="Admin account" detail={tenant.email} />
              <Stage tone={tenant.db_name ? 'done' : 'failed'} title="Database" detail={tenant.db_name || 'Not created'} />
              <Stage tone={domain ? 'done' : 'failed'} title="Web address" detail={domain || 'Not added'} />
              <Stage title="Website" {...website} />
            </ol>

            {showCommands ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b px-6 py-3">
                  <p className={cn('text-sm', offline && 'text-red-700')}>
                    {offline && 'The website is not answering. '}
                    First point DNS for <b>{domain}</b> to the server. Skip steps already done.
                  </p>
                  {!offline && <Button size="sm" variant="ghost" onClick={() => setChosen(false)}>Back to summary</Button>}
                </div>
                {steps ? (
                  <>
                    <Commands steps={steps} />
                    <p className="border-t bg-amber-500/10 px-6 py-2.5 text-xs">
                      Ports assigned automatically: frontend <b>{tenant.port}</b>, backend <b>{backendPort}</b>. Check the backend port is free; each extra backend also runs the background jobs for all clients.
                    </p>
                  </>
                ) : (
                  <p className="p-6 text-sm text-muted-foreground">
                    {tenant.port ? 'The saved web address is not a valid domain.' : 'This client has no port yet. Open Edit and save once.'}
                  </p>
                )}
              </>
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 py-10 text-center">
                <span className={cn(
                  'flex h-16 w-16 items-center justify-center rounded-full',
                  online ? 'bg-emerald-500/10 text-emerald-600' : 'bg-muted text-muted-foreground'
                )}
                >
                  {online ? <Check className="h-8 w-8" /> : domain ? <Loader2 className="h-8 w-8 animate-spin" /> : <Circle className="h-8 w-8" />}
                </span>
                <p className="text-2xl font-semibold">
                  {online ? `${name} is online` : domain ? 'Checking the website…' : 'Add a web address'}
                </p>
                <p className="max-w-md text-sm text-muted-foreground">
                  {online ? `The website answered your browser${status.at ? ` at ${status.at.toLocaleTimeString()}` : ''}. This does not test the backend.`
                    : domain ? 'This takes a few seconds.'
                      : 'This client cannot go online until it has a web address.'}
                </p>
                <div className="mt-2 flex flex-wrap justify-center gap-2">
                  {!domain && <Button onClick={onEdit}>Add web address</Button>}
                  {online && (
                    <Button asChild className="gap-1.5">
                      <a href={`https://${domain}/`} target="_blank" rel="noreferrer">Open site <ExternalLink className="h-3.5 w-3.5" /></a>
                    </Button>
                  )}
                  {domain && (
                    <Button variant="outline" className="gap-1.5" onClick={() => setChosen(true)}>
                      <Terminal className="h-4 w-4" /> Server commands
                    </Button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default TenantSetupDialog;
