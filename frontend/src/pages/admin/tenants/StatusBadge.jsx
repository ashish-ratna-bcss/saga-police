import React from 'react';
import { Check, ChevronRight, Loader2, Minus, X } from 'lucide-react';
import { cn } from '../../../lib/utils';

const STATES = {
  online: { label: 'Online', hint: 'Website answering', Icon: Check, dot: 'bg-emerald-500', text: 'text-emerald-700' },
  offline: { label: 'Not reachable', hint: 'View setup steps', Icon: X, dot: 'bg-red-500', text: 'text-red-700' },
  nodomain: { label: 'No domain', hint: 'Add a web address', Icon: Minus, dot: 'bg-amber-500', text: 'text-amber-700' },
  checking: { label: 'Checking', hint: 'Please wait', Icon: Loader2, dot: 'bg-sky-500', text: 'text-sky-700', spin: true },
};

/** Status marker: a solid coloured dot and label, with an optional second line. */
const StatusBadge = ({ state, onClick, detailed = false }) => {
  const { label, hint, Icon, dot, text, spin } = STATES[state] || STATES.checking;
  return (
    <button
      type="button"
      onClick={onClick}
      className="group inline-flex items-center gap-2.5 whitespace-nowrap rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      title="View setup status"
    >
      <span className={cn('flex shrink-0 items-center justify-center rounded-full text-white', dot, detailed ? 'h-7 w-7' : 'h-4 w-4')}>
        <Icon className={cn(detailed ? 'h-4 w-4' : 'h-2.5 w-2.5', spin && 'animate-spin')} strokeWidth={3} />
      </span>
      <span className="leading-tight">
        <span className={cn('block text-sm font-semibold', text)}>{label}</span>
        {detailed && (
          <span className="flex items-center text-[11px] text-muted-foreground group-hover:text-primary">
            {hint} <ChevronRight className="h-3 w-3" />
          </span>
        )}
      </span>
    </button>
  );
};

export default StatusBadge;
