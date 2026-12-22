"use client";

import { friendlyError, responseError } from "../lib/requestError";

import { ErrorNotice } from "./ui/ErrorState";

import { useState } from "react";
import { Download, Shield, Trash2 } from "lucide-react";
import { authClient } from "../lib/auth-client";
import { clearCirkitBrowserData, notifyCirkitSignOut } from "../utils/browserPrivacy";
import { triggerBlobDownload } from "../utils/dom";
import { Modal } from "./ui/modal";
import { LoadingButton } from "./ui/CircuitLoader";

export function PrivacySettings({ email, hasPassword }: { email: string; hasPassword: boolean }) {
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState("");
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [deleteCode, setDeleteCode] = useState("");
  const [codeSent, setCodeSent] = useState(false);
  const [revoking, setRevoking] = useState(false);
  const [sessionMessage, setSessionMessage] = useState("");
  const [resetOpen, setResetOpen] = useState(false);

  async function downloadData() {
    setExporting(true);
    setExportError("");
    try {
      const response = await fetch("/api/account/export", { cache: "no-store" });
      if (!response.ok) throw responseError(response.status, await response.json().catch(() => null), "Could not download account data.");
      triggerBlobDownload(await response.blob(), "cirkit-account-data.json");
    } catch (error) {
      setExportError(friendlyError(error, "Could not download account data. Try again."));
    } finally {
      setExporting(false);
    }
  }

  async function revokeSessions() {
    setRevoking(true);
    setSessionMessage("");
    try {
      const result = await authClient.revokeOtherSessions();
      setSessionMessage(result.error ? "Could not revoke sessions. Try again." : "All other sessions have been revoked.");
    } catch {
      setSessionMessage("Could not revoke sessions. Try again.");
    } finally {
      setRevoking(false);
    }
  }

  function closeDeletion() {
    if (deleting) return;
    setOpen(false);
    setPassword("");
    setConfirmation("");
    setDeleteError("");
    setDeleteCode("");
    setCodeSent(false);
  }

  async function deleteAccount(event: React.FormEvent) {
    event.preventDefault();
    if (confirmation !== "DELETE" || (hasPassword ? !password : !deleteCode) || deleting) return;
    setDeleting(true);
    setDeleteError("");
    try {
      const result = await authClient.deleteUser(hasPassword ? { password } : { token: deleteCode.trim().toLowerCase() });
      if (result.error || !result.data?.success || result.data.message !== "User deleted") {
        setDeleteError(result.error?.message || "Could not delete your account. Try again.");
        setDeleting(false);
        return;
      }
      clearCirkitBrowserData(true);
      notifyCirkitSignOut(true);
      window.location.replace("/");
    } catch {
      setDeleteError("Could not delete your account. Try again.");
      setDeleting(false);
    }
  }

  return (
    <section className="cb-settings-section" aria-labelledby="cb-privacy-heading">
      <div className="cb-settings-section-head">
        <h2 id="cb-privacy-heading">Privacy &amp; data</h2>
      </div>
      <div className="cb-settings-card">
        <div className="cb-settings-row">
          <div className="cb-settings-row-info">
            <span className="cb-settings-row-label">Download your data</span>
            <p className="cb-settings-row-desc">Export your account, circuits, preferences and session information as JSON. Keep the file private; circuits may contain credentials or confidential code.</p>
            {exportError && <ErrorNotice message={exportError} compact />}
          </div>
          <LoadingButton className="cb-privacy-button" loading={exporting} loadingLabel="Preparing export" onClick={() => void downloadData()}>
            <Download size={15} aria-hidden="true" /> Download
          </LoadingButton>
        </div>
        <div className="cb-settings-row">
          <div className="cb-settings-row-info">
            <span className="cb-settings-row-label">Clear data on this browser</span>
            <p className="cb-settings-row-desc">Reset local layout, sound, lesson progress and firmware cache. Saved circuits and your account are unchanged.</p>
          </div>
          <button type="button" className="cb-privacy-button" onClick={() => setResetOpen(true)}>Clear browser data</button>
        </div>
        <div className="cb-settings-row">
          <div className="cb-settings-row-info">
            <span className="cb-settings-row-label">Sign out other devices</span>
            <p className="cb-settings-row-desc">Revoke all other active sessions while keeping this session signed in.</p>
            {sessionMessage && <p className="cb-settings-row-desc" role="status">{sessionMessage}</p>}
          </div>
          <LoadingButton className="cb-privacy-button" loading={revoking} loadingLabel="Revoking sessions" onClick={() => void revokeSessions()}>
            <Shield size={15} aria-hidden="true" /> Revoke sessions
          </LoadingButton>
        </div>
        <div className="cb-settings-row">
          <div className="cb-settings-row-info">
            <span className="cb-settings-row-label">Delete account</span>
            <p className="cb-settings-row-desc">Permanently remove your account, saved circuits, sessions and consent records. Copies previously made by other users may remain.</p>
          </div>
          <button type="button" className="cb-privacy-button cb-privacy-danger" onClick={() => setOpen(true)}>
            <Trash2 size={15} aria-hidden="true" /> Delete account
          </button>
        </div>
      </div>

      <Modal open={resetOpen} onClose={() => setResetOpen(false)} labelledBy="cb-privacy-clear-title">
        <div className="cb-modal-header"><h2 className="cb-modal-title" id="cb-privacy-clear-title">Clear browser data?</h2></div>
        <div className="cb-modal-body cb-privacy-dialog">
          <p>This resets your local settings and lesson progress, and clears cached firmware on this tab. Saved projects are not deleted.</p>
          <div className="cb-privacy-actions">
            <button type="button" className="cb-privacy-button" data-initial-focus onClick={() => setResetOpen(false)}>Cancel</button>
            <button type="button" className="cb-privacy-button cb-privacy-danger" onClick={() => { clearCirkitBrowserData(true); window.location.reload(); }}>Clear data</button>
          </div>
        </div>
      </Modal>

      <Modal open={open} onClose={closeDeletion} labelledBy="cb-privacy-delete-title">
        <div className="cb-modal-header"><h2 className="cb-modal-title" id="cb-privacy-delete-title">Permanently delete account?</h2></div>
        <form className="cb-modal-body cb-privacy-dialog" onSubmit={(event) => void deleteAccount(event)}>
          <p>You are deleting <strong>{email}</strong>. This cannot be undone. Download your data first if you need a copy.</p>
          {hasPassword ? <><label htmlFor="cb-delete-password">Current password</label>
          <input id="cb-delete-password" data-initial-focus type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} disabled={deleting} required /></> : <>
            <LoadingButton className="cb-privacy-button" loading={deleting} onClick={async () => {
              setDeleting(true); setDeleteError("");
              try {
                const response = await fetch("/api/account/social-delete", { method: "POST" });
                const result: unknown = await response.json().catch(() => null);
                if (!response.ok) throw responseError(response.status, result, "Could not send email.");
                setCodeSent(true);
              } catch (error) { setDeleteError(friendlyError(error, "Could not send email. Try again.")); }
              finally { setDeleting(false); }
            }}>{codeSent ? "Resend confirmation code" : "Send confirmation code"}</LoadingButton>
            {codeSent && <p role="status">Check your verified email for the deletion code.</p>}
            <label htmlFor="cb-delete-code">Email confirmation code</label>
            <input id="cb-delete-code" autoComplete="one-time-code" value={deleteCode} onChange={(event) => setDeleteCode(event.target.value)} disabled={deleting} required />
          </>}
          <label htmlFor="cb-delete-confirm">Type DELETE to confirm</label>
          <input id="cb-delete-confirm" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} disabled={deleting} autoComplete="off" required />
          {deleteError && <ErrorNotice message={deleteError} compact />}
          <div className="cb-privacy-actions">
            <button type="button" className="cb-privacy-button" disabled={deleting} onClick={closeDeletion}>Cancel</button>
            <LoadingButton type="submit" className="cb-privacy-button cb-privacy-danger" loading={deleting} loadingLabel="Deleting account" disabled={confirmation !== "DELETE" || (hasPassword ? !password : !deleteCode)}>Delete permanently</LoadingButton>
          </div>
        </form>
      </Modal>
    </section>
  );
}
