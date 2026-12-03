"use client";

import Link from "next/link";
import {useOperationsFeature} from "@/contexts/ManagerPeriodContext";
import {businessForRole} from "@/lib/manager-period-types";
import { managerResetPasswordSchema } from "@/lib/validations";
import { useState, useEffect, useCallback } from "react";
import { DashboardHeader } from "@/components/dashboard/DashboardHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { toast } from "sonner";
import { staffApps as managerApps, managedStaffRoles as managerRoles, type ManagedStaffRole as ManagerRole, isSupportRole, isProcurementRole } from "@/lib/manager-accounts";
import { Plus, Trash2, KeyRound, UserCircle2, Loader2, Eye, EyeOff, Ban, UserCheck } from "lucide-react";

interface Manager {
  id: string;
  name: string | null;
  email: string | null;
  role: ManagerRole;
  access_removed?: boolean;
  created_at: string;
  suspended: boolean | null;
}

export default function ManagersPage() {
  const {enabled,error:availabilityError,refresh:refreshAvailability}=useOperationsFeature();
  const [managers, setManagers] = useState<Manager[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [appFilter, setAppFilter] = useState<ManagerRole | "all">("all");
  const [addRole, setAddRole] = useState<ManagerRole>("manager");

  // Add dialog
  const [showAdd, setShowAdd] = useState(false);
  const [addName, setAddName] = useState("");
  const [addStartsOn,setAddStartsOn]=useState(()=>new Intl.DateTimeFormat("en-CA",{timeZone:"Africa/Lagos",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date()));
  const [addEmail, setAddEmail] = useState("");
  const [addPassword, setAddPassword] = useState("");
  const [showAddPassword, setShowAddPassword] = useState(false);
  const [addConfirmPassword, setAddConfirmPassword] = useState("");
  const [showAddConfirm, setShowAddConfirm] = useState(false);
  const [addLoading, setAddLoading] = useState(false);
  const [addError, setAddError] = useState("");

  // Delete dialog
  const [deleteTarget, setDeleteTarget] = useState<Manager | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  // Reset password dialog
  const [resetTarget, setResetTarget] = useState<Manager | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [resetLoading, setResetLoading] = useState(false);
  const [resetError, setResetError] = useState("");
  const [showResetPassword, setShowResetPassword] = useState(false);
  const [restoreTarget, setRestoreTarget] = useState<Manager | null>(null);
  const [restoreReason, setRestoreReason] = useState("");
  const [restoreConfirmed, setRestoreConfirmed] = useState(false);
  const [restoreLoading, setRestoreLoading] = useState(false);
  const [restoreError, setRestoreError] = useState("");

  // Suspend
  const [suspendLoading, setSuspendLoading] = useState(false);

  const fetchManagers = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const res = await fetch("/api/managers");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Unable to load accounts");
      setManagers(data);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Unable to load accounts. Please retry.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchManagers();
  }, [fetchManagers]);

  async function handleAdd() {
    setAddError("");
    if(enabled!==true){setAddError("Account creation is briefly paused for the update. Existing accounts remain available.");return;}
    if ((!isProcurementRole(addRole) && !addName.trim()) || !addEmail.trim()) {
      setAddError(isProcurementRole(addRole) ? "Email is required." : "Name and email are required.");
      return;
    }
    if (addPassword.length < 8 || !/[A-Z]/.test(addPassword) || !/[0-9]/.test(addPassword)) {
      setAddError(
        "Password must be at least 8 characters and include an uppercase letter and a number."
      );
      return;
    }
    if (addPassword !== addConfirmPassword) {
      setAddError("Passwords do not match.");
      return;
    }
    setAddLoading(true);
    try {
      const res = await fetch("/api/managers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: addName.trim(),
          starts_on:addStartsOn,
          email: addEmail.trim(),
          password: addPassword,
          role: addRole,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAddError(data.error || "Failed to create manager.");
        return;
      }
      toast.success(isProcurementRole(addRole) && !addName.trim() ? "Sales and Procurement account created" : `Manager account created for ${addName.split(" ")[0]}`);
      setShowAdd(false);
      setAddName("");
      setAddEmail("");
      setAddPassword("");
      setAddConfirmPassword("");
      setAddRole("manager");
      setShowAddPassword(false);
      setShowAddConfirm(false);
      fetchManagers();
    } catch {
      setAddError("Network error. Please try again.");
    } finally {
      setAddLoading(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleteLoading(true);
    try {
      const res = await fetch(`/api/managers/${deleteTarget.id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        toast.success(`Access removed for ${deleteTarget.name || "Manager"}`);
        setDeleteTarget(null);
        fetchManagers();
      } else {
        const data = await res.json();
        toast.error(data.error || "Failed to delete manager.");
      }
    } catch {
      toast.error("Network error. Refresh accounts to check the result before retrying.");
    } finally {
      setDeleteLoading(false);
    }
  }

  async function handleResetPassword() {
    if (!resetTarget || resetLoading) return;
    setResetError("");
    const parsed = managerResetPasswordSchema.safeParse({ password: newPassword });
    if (!parsed.success) {
      setResetError(parsed.error.issues.map(issue => issue.message).join(". "));
      return;
    }
    setResetLoading(true);
    try {
      const res = await fetch(`/api/managers/${resetTarget.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: newPassword }),
      });
      if (res.ok) {
        toast.success(`Password updated for ${resetTarget.name || "manager"}`);
        setResetTarget(null);
        setNewPassword("");
      } else {
        const data = await res.json();
        setResetError(data.error || "Failed to update password. Please retry.");
      }
    } catch {
      setResetError("Unable to confirm the password update. Your entry is still here; retry to set the same password.");
    } finally {
      setResetLoading(false);
    }
  }

  async function handleRestore() {
    if (!restoreTarget || restoreLoading || !restoreConfirmed || !restoreReason.trim()) return;
    setRestoreLoading(true);
    setRestoreError("");
    try {
      const res = await fetch(`/api/managers/${restoreTarget.id}/restore`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: restoreReason.trim(), confirm_same_person: true }),
      });
      const data = await res.json();
      if (!res.ok) {
        setRestoreError(data.error || "Unable to restore access. Please retry.");
        return;
      }
      toast.success("Account restored. Review its details, then select Reactivate to enable sign-in.");
      setRestoreTarget(null);
      fetchManagers();
    } catch {
      setRestoreError("Unable to confirm restoration. Retry this action to check and finish restoring access.");
    } finally {
      setRestoreLoading(false);
    }
  }

  async function handleSuspend(manager: Manager, suspend: boolean) {
    setSuspendLoading(true);
    try {
      const res = await fetch(`/api/managers/${manager.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ suspended: suspend }),
      });
      if (res.ok) {
        toast.success(
          suspend
            ? `${manager.name || "Manager"} has been suspended`
            : `${manager.name || "Manager"} has been reactivated`
        );
        fetchManagers();
      } else {
        const data = await res.json();
        toast.error(data.error || "Failed to update manager.");
      }
    } catch {
      toast.error("Network error. Refresh accounts to check the current status.");
    } finally {
      setSuspendLoading(false);
    }
  }

  const formatDate = (dateStr: string) =>
    new Date(dateStr).toLocaleDateString("en-CA", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });

  return (
    <div className="flex flex-col min-h-full">
      <DashboardHeader
        title="Manage Accounts"
        subtitle="Staff access for Farm, Property and Content"
        actions={
          <Button disabled={enabled!==true} onClick={() => setShowAdd(true)} size="sm">
            <Plus className="h-4 w-4 mr-1.5" />
            Add Manager
          </Button>
        }
      />

      <div className="mx-auto w-full flex-1 p-6 max-w-3xl">
        {enabled!==true&&<p role={availabilityError?"alert":"status"} className="mb-4 rounded-lg border bg-white p-4 text-sm">{availabilityError||"Account creation is briefly paused for the update. Existing accounts and records remain available."}<button className="ml-2 min-h-11 underline" onClick={refreshAvailability}>Refresh availability</button></p>}
        <div className="mb-5 space-y-1.5">
          <Label htmlFor="account-filter">Filter by app</Label>
          <select id="account-filter" value={appFilter} onChange={(event) => setAppFilter(event.target.value as ManagerRole | "all")} className="h-11 w-full rounded-md border bg-white px-3 text-sm">
            <option value="all">All apps</option>
            {managerRoles.map((role) => <option key={role} value={role}>{managerApps[role].label}</option>)}
          </select>
        </div>
        {loadError ? <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">{loadError}<Button className="ml-3" variant="outline" onClick={fetchManagers}>Retry</Button></div> :
        loading ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground py-8">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading managers...
          </div>
        ) : managers.length === 0 ? (
          <div className="rounded-xl border border-dashed border-gray-200 bg-white p-10 text-center">
            <UserCircle2 className="h-10 w-10 mx-auto text-gray-300 mb-3" />
            <p className="text-sm font-medium text-gray-500">No managers yet</p>
            <p className="text-xs text-gray-600 mt-1">
              Add a staff account with access to the appropriate app
            </p>
            <Button
              size="sm"
              variant="outline"
              className="mt-4"
              disabled={enabled!==true}
              onClick={() => setShowAdd(true)}
            >
              <Plus className="h-4 w-4 mr-1.5" />
              Add First Manager
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            {appFilter !== "all" && !managers.some((m) => m.role === appFilter) && <p className="rounded-lg border bg-white p-5 text-sm text-gray-600">No accounts for this app yet.</p>}
            {managers.filter((m) => appFilter === "all" || m.role === appFilter).map((m) => (
              <div
                key={m.id}
                className="flex flex-wrap items-center gap-4 rounded-xl border border-gray-100 bg-white px-5 py-4 shadow-sm"
              >
                <div className="h-10 w-10 rounded-full bg-[#1B4332]/10 flex items-center justify-center shrink-0">
                  <span className="text-sm font-bold text-[#1B4332]">
                    {(m.name || m.email || "M")[0].toUpperCase()}
                  </span>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-semibold text-gray-900 truncate">
                      {m.name || "—"}
                    </p>
                    {(m.suspended || m.access_removed) && (
                      <span className="inline-flex items-center rounded-full bg-red-50 px-2 py-0.5 text-[10px] font-semibold text-red-600 border border-red-100 shrink-0">
                        {m.access_removed ? "Access removed" : "Suspended"}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-gray-500 truncate">{m.email}</p>
                  <p className="text-xs font-semibold text-gray-700 mt-1">{managerApps[m.role].label}</p>
                  <p className="text-[11px] text-gray-600 mt-0.5">
                    Added {formatDate(m.created_at)}
                  </p>
                </div>
                {enabled===true&&<Link href={isProcurementRole(m.role)?'/dashboard/wallet':isSupportRole(m.role)?'/dashboard/farm/support':`/dashboard/managers/${m.id}?business=${businessForRole(m.role)}`} className="inline-flex min-h-11 items-center rounded-lg border px-3 text-xs font-semibold">{isProcurementRole(m.role)?'Open wallet':isSupportRole(m.role)?'Assign limited access':'View records'}</Link>}
                {m.access_removed && <Button variant="outline" className="min-h-11" onClick={() => {
                  setRestoreTarget(m); setRestoreReason(""); setRestoreConfirmed(false); setRestoreError("");
                }}><UserCheck className="mr-1.5 h-4 w-4" />Restore access</Button>}
                {!m.access_removed && <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setResetTarget(m);
                      setNewPassword("");
                      setResetError("");
                      setShowResetPassword(false);
                    }}
                    className="min-h-11 px-3 text-xs gap-1.5"
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                    Reset Password
                  </Button>
                  {m.suspended ? (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleSuspend(m, false)}
                      disabled={suspendLoading}
                      className="min-h-11 px-3 text-xs gap-1.5 text-green-800 hover:text-green-900 hover:border-green-200"
                    >
                      <UserCheck className="h-3.5 w-3.5" />
                      Reactivate
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleSuspend(m, true)}
                      disabled={suspendLoading}
                      className="min-h-11 px-3 text-xs gap-1.5 text-amber-800 hover:text-amber-900 hover:border-amber-200"
                    >
                      <Ban className="h-3.5 w-3.5" />
                      Suspend
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setDeleteTarget(m)}
                    className="min-h-11 px-3 text-xs gap-1.5 text-red-700 hover:text-red-800 hover:border-red-200"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remove access
                  </Button>
                </div>}
              </div>
            ))}
          </div>
        )}

        {/* Login instructions */}
        <div className="mt-6 rounded-xl bg-[#1B4332]/5 border border-[#1B4332]/10 p-4">
          <p className="text-sm font-semibold text-[#1B4332] mb-1">
            How managers log in
          </p>
          <p className="text-xs text-gray-600">
            Each account can access its assigned app. Share its email, password and the appropriate login link securely.
          </p>
          <ul className="mt-3 space-y-2 text-xs">{managerRoles.map((role) => <li key={role}><a className="font-semibold underline break-all" href={managerApps[role].login}>{managerApps[role].label}: {managerApps[role].login}</a></li>)}</ul>
        </div>
      </div>

      {/* Add Manager Dialog */}
      <Dialog
        open={showAdd}
        onOpenChange={(o) => {
          setShowAdd(o);
          if (!o) {
            setAddName("");
            setAddEmail("");
            setAddPassword("");
            setAddConfirmPassword("");
            setShowAddPassword(false);
            setShowAddConfirm(false);
            setAddError("");
            setAddRole("manager");
          }
        }}
      >
        <DialogContent data-hq className="max-w-md max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Add Staff Account</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="m-app">App access</Label>
              <select id="m-app" value={addRole} onChange={(event) => setAddRole(event.target.value as ManagerRole)} className="h-11 w-full rounded-md border bg-white px-3 text-sm">
                {managerRoles.map((role) => <option key={role} value={role}>{managerApps[role].label}</option>)}
              </select>
              <p className="text-xs text-muted-foreground">Access is limited to this app. This does not grant CEO access.</p>
            </div>
            {addError && (
              <div className="rounded-lg bg-red-50 border border-red-100 px-4 py-3 text-sm text-red-600">
                {addError}
              </div>
            )}
            {isProcurementRole(addRole)&&<p className="text-xs text-slate-600">This login is shown as “Sales and Procurement”. It opens only the Sales and Procurement wallet. No name or start date is needed.</p>}
            {!isProcurementRole(addRole)&&<div className="space-y-1.5">
              <Label htmlFor="m-name">Full Name</Label>
              <Input
                id="m-name"
                placeholder="e.g. Chidi Okeke"
                value={addName}
                onChange={(e) => setAddName(e.target.value)}
              />
            </div>}
            {!isSupportRole(addRole)&&!isProcurementRole(addRole)&&<div className="space-y-1.5">
              <Label htmlFor="m-start">Work start date</Label>
              <Input id="m-start" type="date" required value={addStartsOn} onChange={e=>setAddStartsOn(e.target.value)}/>
              <p className="text-xs text-slate-600">Personal activity starts here. Existing business records stay with their original accounts.</p>
            </div>}
            {isSupportRole(addRole)&&<p className="text-xs text-slate-600">This support account starts with no access. Assign limited health or financial access separately after creation.</p>}
            <div className="space-y-1.5">
              <Label htmlFor="m-email">Email Address</Label>
              <Input
                id="m-email"
                type="email"
                placeholder="manager@primefield.ng"
                value={addEmail}
                onChange={(e) => setAddEmail(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="m-password">Password</Label>
              <div className="relative">
                <Input
                  id="m-password"
                  type={showAddPassword ? "text" : "password"}
                  placeholder="e.g. Primefield1"
                  value={addPassword}
                  onChange={(e) => setAddPassword(e.target.value)}
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowAddPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  tabIndex={-1}
                  aria-label={showAddPassword ? "Hide password" : "Show password"}
                >
                  {showAddPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
              <p className="text-xs text-muted-foreground">
                Min. 8 characters, one uppercase letter, one number. Share
                securely with the manager.
              </p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="m-confirm">Confirm Password</Label>
              <div className="relative">
                <Input
                  id="m-confirm"
                  type={showAddConfirm ? "text" : "password"}
                  placeholder="Repeat password"
                  value={addConfirmPassword}
                  onChange={(e) => setAddConfirmPassword(e.target.value)}
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowAddConfirm((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  tabIndex={-1}
                  aria-label={showAddConfirm ? "Hide password" : "Show password"}
                >
                  {showAddConfirm ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setShowAdd(false)}
              disabled={addLoading}
            >
              Cancel
            </Button>
            <Button onClick={handleAdd} disabled={addLoading}>
              {addLoading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                  Creating...
                </>
              ) : (
                "Create Account"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <AlertDialog
        open={!!deleteTarget}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
      >
        <AlertDialogContent data-hq>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove account access?</AlertDialogTitle>
            <AlertDialogDescription>
              This will remove access for{" "}
              <strong>{deleteTarget?.name || deleteTarget?.email}</strong>&apos;s
              account. They will no longer be able to use their assigned app.
              Their historical entries and attribution will be preserved. The email remains reserved for this person. Restore access is only for the same person; use a separate account for a new manager.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteLoading}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              disabled={deleteLoading}
              className="bg-red-500 hover:bg-red-600"
            >
              {deleteLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                "Yes, Remove Access"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Reset Password Dialog */}
      <Dialog
        open={!!resetTarget}
        onOpenChange={(o) => {
          if (!o && !resetLoading) {
            setResetTarget(null);
            setNewPassword("");
            setResetError("");
            setShowResetPassword(false);
          }
        }}
      >
        <DialogContent data-hq className="max-w-sm max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Reset Password</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <p className="text-sm text-muted-foreground">
              Set a new password for{" "}
              <strong>{resetTarget?.name || resetTarget?.email}</strong>.
            </p>
            <div className="space-y-1.5">
              <Label htmlFor="new-pwd">New Password</Label>
              <div className="relative"><Input
                id="new-pwd"
                type={showResetPassword ? "text" : "password"}
                autoComplete="new-password"
                disabled={resetLoading}
                aria-describedby="reset-requirements reset-error"
                aria-invalid={!!resetError}
                className="pr-12"
                value={newPassword}
                onChange={(e) => { setNewPassword(e.target.value); setResetError(""); }}
              /><button type="button" aria-label={showResetPassword ? "Hide password" : "Show password"} aria-pressed={showResetPassword} onClick={() => setShowResetPassword(value => !value)} className="absolute right-0 top-0 flex min-h-11 min-w-11 items-center justify-center rounded-md focus-visible:ring-2">
                {showResetPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button></div>
              <p id="reset-requirements" className="text-sm text-muted-foreground">At least 8 characters, one uppercase letter and one number. This does not change account access.</p>
              <p id="reset-error" role={resetError ? "alert" : undefined} className="text-sm text-red-700">{resetError}</p>
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => { setResetTarget(null); setNewPassword(""); setResetError(""); setShowResetPassword(false); }}
              disabled={resetLoading}
            >
              Cancel
            </Button>
            <Button
              onClick={handleResetPassword}
              disabled={resetLoading}
            >
              {resetLoading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                  Updating...
                </>
              ) : (
                "Update Password"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={!!restoreTarget} onOpenChange={open => { if (!open && !restoreLoading) setRestoreTarget(null); }}>
        <DialogContent data-hq className="max-w-md max-h-[90dvh] overflow-y-auto">
          <DialogHeader><DialogTitle>Restore account access</DialogTitle></DialogHeader>
          <p className="text-sm">Restore <strong>{restoreTarget?.name}</strong> ({restoreTarget?.email}) to account management. Their password, role, responsibility period and historical records stay unchanged.</p>
          <p className="text-sm font-medium">The account stays Suspended. Review its details, then select Reactivate separately to enable sign-in.</p>
          <p className="text-sm">This is for the same person returning. A new manager needs a separate account and must not inherit this history.</p>
          <label className="flex min-h-11 items-start gap-3 text-sm"><input type="checkbox" className="mt-1 h-5 w-5 shrink-0" checked={restoreConfirmed} disabled={restoreLoading} onChange={event => setRestoreConfirmed(event.target.checked)} />I confirm this is the same person, not a replacement manager.</label>
          <div className="space-y-1.5"><Label htmlFor="restore-reason">Reason for restoring access</Label><Input id="restore-reason" value={restoreReason} disabled={restoreLoading} maxLength={500} onChange={event => setRestoreReason(event.target.value)} /></div>
          {restoreError && <p role="alert" className="text-sm text-red-700">{restoreError}</p>}
          <DialogFooter><Button variant="outline" disabled={restoreLoading} onClick={() => setRestoreTarget(null)}>Cancel</Button><Button disabled={restoreLoading || !restoreConfirmed || !restoreReason.trim()} onClick={handleRestore}>{restoreLoading ? "Restoring..." : "Confirm restoration"}</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
