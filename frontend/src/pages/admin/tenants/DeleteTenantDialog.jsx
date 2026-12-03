import React, { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import api from '../../../lib/api';
import { Button } from '../../../components/ui/button';
import { Input } from '../../../components/ui/input';
import { Label } from '../../../components/ui/label';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '../../../components/ui/dialog';

const DeleteTenantDialog = ({ tenant, onClose, onDeleted }) => {
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);

  const remove = async (e) => {
    e.preventDefault();
    if (typed !== tenant.username) return;
    setBusy(true);
    try {
      await api.delete(`/users/${tenant.id}`);
      toast.success('Admin account deleted');
      onDeleted();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Delete failed');
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(v) => !v && !busy && onClose()}>
      <DialogContent className="w-[95vw] max-w-lg">
        <DialogHeader>
          <DialogTitle>Delete admin of {tenant.blurasagatitle || tenant.username}?</DialogTitle>
          <DialogDescription>This cannot be undone from this screen.</DialogDescription>
        </DialogHeader>
        <form onSubmit={remove} className="space-y-4">
          <ul className="list-disc space-y-1 rounded-md border border-red-500/40 bg-red-500/5 py-3 pl-8 pr-3 text-sm">
            <li>Only the admin login is removed.</li>
            <li>
              {tenant.users_count ? `Its ${tenant.users_count} user account(s) are not removed and may still be able to sign in.` : 'It has no other user accounts.'}
            </li>
            <li>The database {tenant.db_name || ''} stays on the server.</li>
            <li>The running backend, Nginx site and certificate are not removed.</li>
          </ul>
          <div className="space-y-1.5">
            <Label htmlFor="confirm-delete">Type <b>{tenant.username}</b> to confirm</Label>
            <Input id="confirm-delete" autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} />
          </div>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
            <Button type="submit" variant="destructive" disabled={busy || typed !== tenant.username}>
              {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Delete admin
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default DeleteTenantDialog;
