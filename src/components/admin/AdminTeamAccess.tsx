import { useCallback, useEffect, useState } from 'react';
import { Crown, MailPlus, Shield, Trash2, UserCheck } from 'lucide-react';
import { z } from 'zod';
import { DESIGNATED_OWNER_EMAILS, useAuth } from '../../context/AuthContext';
import { useStore } from '../../context/StoreContext';
import {
  fetchAllAdminInvites,
  fetchAllAdminUsers,
  grantAdminAccessByEmail,
  revokeAdminAccess,
  updateAdminUserRole,
} from '../../lib/storeService';
import type { AdminInvite, AdminUser } from '../../types/store';
import { ConfirmModal } from '../ConfirmModal';

const grantEmailSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.').max(200),
  role: z.enum(['owner', 'admin']),
});

export function AdminTeamAccess() {
  const { user, isOwner } = useAuth();
  const { notify } = useStore();

  const [emailInput, setEmailInput] = useState('');
  const [roleInput, setRoleInput] = useState<'owner' | 'admin'>('owner');
  const [submitting, setSubmitting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [adminUsers, setAdminUsers] = useState<AdminUser[]>([]);
  const [invites, setInvites] = useState<AdminInvite[]>([]);
  const [revokeTarget, setRevokeTarget] = useState<{ email: string; uid?: string } | null>(null);

  const loadTeam = useCallback(async () => {
    setLoading(true);
    try {
      const [usersList, invitesList] = await Promise.all([
        fetchAllAdminUsers(),
        fetchAllAdminInvites(),
      ]);
      setAdminUsers(usersList);
      setInvites(invitesList);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Unable to load admin team list.');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    void loadTeam();
  }, [loadTeam]);

  const handleGrant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !isOwner) {
      notify('error', 'Only store owners can grant or change admin access.');
      return;
    }

    const parsed = grantEmailSchema.safeParse({ email: emailInput, role: roleInput });
    if (!parsed.success) {
      notify('error', parsed.error.issues[0]?.message || 'Enter a valid email.');
      return;
    }

    setSubmitting(true);
    try {
      await grantAdminAccessByEmail(
        parsed.data.email,
        parsed.data.role,
        user.uid,
        user.email || '',
      );
      notify(
        'success',
        `${parsed.data.email.toLowerCase()} now has ${parsed.data.role === 'owner' ? 'Owner' : 'Admin'} access once signed in with a verified email.`,
      );
      setEmailInput('');
      await loadTeam();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Unable to grant access.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRoleToggle = async (admin: AdminUser) => {
    if (!isOwner) return;
    if (admin.uid === user?.uid) {
      notify('error', 'You cannot demote your own active session.');
      return;
    }
    const nextRole = admin.role === 'owner' ? 'admin' : 'owner';
    try {
      await updateAdminUserRole(admin.uid, nextRole, admin.email);
      notify('success', `Updated ${admin.email} to ${nextRole}.`);
      await loadTeam();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Unable to update role.');
    }
  };

  const confirmRevoke = async () => {
    if (!revokeTarget) return;
    try {
      await revokeAdminAccess(revokeTarget.email, revokeTarget.uid);
      notify('success', `Revoked admin access for ${revokeTarget.email}.`);
      setRevokeTarget(null);
      await loadTeam();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Unable to revoke access.');
    }
  };

  // Merge active admins and pending/granted invites cleanly by normalized email
  const mergedRows = new Map<
    string,
    {
      email: string;
      role: 'owner' | 'admin';
      activeAdmin?: AdminUser;
      invite?: AdminInvite;
      isPrimaryOwner: boolean;
    }
  >();

  for (const primaryEmail of DESIGNATED_OWNER_EMAILS) {
    mergedRows.set(primaryEmail, {
      email: primaryEmail,
      role: 'owner',
      isPrimaryOwner: true,
    });
  }

  for (const inv of invites) {
    const key = inv.email.trim().toLowerCase();
    const existing = mergedRows.get(key);
    mergedRows.set(key, {
      email: key,
      role: inv.role,
      activeAdmin: existing?.activeAdmin,
      invite: inv,
      isPrimaryOwner: existing?.isPrimaryOwner || false,
    });
  }

  for (const adm of adminUsers) {
    const key = adm.email.trim().toLowerCase();
    const existing = mergedRows.get(key);
    mergedRows.set(key, {
      email: key,
      role: adm.role,
      activeAdmin: adm,
      invite: existing?.invite,
      isPrimaryOwner:
        existing?.isPrimaryOwner ||
        DESIGNATED_OWNER_EMAILS.includes(key as (typeof DESIGNATED_OWNER_EMAILS)[number]),
    });
  }

  const rows = Array.from(mergedRows.values());

  return (
    <div className="space-y-6">
      <div className="bg-white border border-zinc-200 rounded-xl p-6 space-y-5">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Crown className="w-5 h-5 text-blue-600" />
            <h2 className="font-display text-lg font-semibold text-zinc-900">
              Store Owners & Admin Access
            </h2>
          </div>
          <p className="text-sm text-zinc-600">
            Add any email address below to make them an Owner or Admin. Access activates automatically as soon as they sign in with a verified email (such as Continue with Google or verified Email/Password).
          </p>
        </div>

        {isOwner ? (
          <form onSubmit={handleGrant} className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-2">
            <div className="sm:col-span-6">
              <label htmlFor="grant-admin-email" className="block text-xs font-medium text-zinc-700 mb-1">
                Email Address
              </label>
              <input
                id="grant-admin-email"
                type="email"
                required
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                placeholder="partner@example.com"
                className="w-full px-3.5 py-2.5 text-sm border border-zinc-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div className="sm:col-span-3">
              <label htmlFor="grant-admin-role" className="block text-xs font-medium text-zinc-700 mb-1">
                Role
              </label>
              <select
                id="grant-admin-role"
                value={roleInput}
                onChange={(e) => setRoleInput(e.target.value as 'owner' | 'admin')}
                className="w-full px-3 py-2.5 text-sm border border-zinc-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="owner">Owner (Full + Team)</option>
                <option value="admin">Admin (Operations)</option>
              </select>
            </div>

            <div className="sm:col-span-3 flex items-end">
              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium bg-zinc-900 text-white rounded-lg hover:bg-zinc-800 disabled:opacity-60"
              >
                <MailPlus className="w-4 h-4" />
                <span>{submitting ? 'Adding...' : 'Add Access'}</span>
              </button>
            </div>
          </form>
        ) : (
          <div className="p-4 bg-zinc-50 border border-zinc-200 rounded-lg text-xs text-zinc-600">
            Only accounts with the <span className="font-semibold text-zinc-900">Owner</span> role can add or remove other owners and admins.
          </div>
        )}
      </div>

      <div className="bg-white border border-zinc-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-zinc-200 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-zinc-900">
            Authorized Owners & Administrators ({rows.length})
          </h3>
          {loading && <span className="text-xs text-zinc-500">Refreshing...</span>}
        </div>

        <div className="divide-y divide-zinc-200">
          {rows.map((row) => {
            const isSelf = row.email === (user?.email || '').toLowerCase();
            return (
              <div
                key={row.email}
                className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium text-zinc-900 break-all">
                      {row.email}
                    </span>
                    {isSelf && (
                      <span className="text-[11px] font-medium text-blue-600">You</span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-500">
                    <span className="inline-flex items-center gap-1 font-medium text-zinc-700 capitalize">
                      {row.role === 'owner' ? (
                        <Crown className="w-3.5 h-3.5 text-blue-600" />
                      ) : (
                        <Shield className="w-3.5 h-3.5 text-zinc-500" />
                      )}
                      {row.role}
                    </span>
                    <span>·</span>
                    <span>
                      {row.activeAdmin ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                          <UserCheck className="w-3.5 h-3.5" />
                          Active
                        </span>
                      ) : row.isPrimaryOwner ? (
                        'Direct Primary Owner (activates on sign-in)'
                      ) : (
                        'Ready — activates on next verified sign-in'
                      )}
                    </span>
                  </div>
                </div>

                {isOwner && !row.isPrimaryOwner && !isSelf && (
                  <div className="flex items-center gap-2 shrink-0">
                    {row.activeAdmin && (
                      <button
                        type="button"
                        onClick={() => void handleRoleToggle(row.activeAdmin!)}
                        className="px-3 py-1.5 text-xs font-medium border border-zinc-200 rounded-lg text-zinc-700 hover:bg-zinc-50"
                      >
                        {row.role === 'owner' ? 'Switch to Admin' : 'Make Owner'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setRevokeTarget({ email: row.email, uid: row.activeAdmin?.uid })
                      }
                      aria-label={`Revoke access for ${row.email}`}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium border border-red-200 text-red-600 rounded-lg hover:bg-red-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Revoke</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <ConfirmModal
        open={Boolean(revokeTarget)}
        title="Revoke Administrator Access?"
        description={`Remove ${revokeTarget?.email || 'this account'} from store administration? They will lose access to the Admin Dashboard immediately.`}
        confirmLabel="Revoke Access"
        destructive
        onCancel={() => setRevokeTarget(null)}
        onConfirm={() => void confirmRevoke()}
      />
    </div>
  );
}
