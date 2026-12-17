"use client";

import { useState, useTransition } from "react";
import { saveBetaSettings } from "../app/(app)/(workspace)/profile/actions";
import { BETA_DEVICES, betaOptions, defaultBeta, type BetaPreferences } from "./betaOptions";

const componentOptions = betaOptions.filter(([id]) => BETA_DEVICES.has(id));
const behaviorOptions = betaOptions.filter(([id]) => !BETA_DEVICES.has(id));

export function BetaSettings({
  userId,
  settings,
  disabledBoardIds,
}: {
  userId: string;
  settings: BetaPreferences | null;
  disabledBoardIds: string[];
}) {
  const { enabled, options } = settings ?? defaultBeta;
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const activeCount = options.filter((id) =>
    !disabledBoardIds.includes(id) && betaOptions.some(([optionId]) => optionId === id),
  ).length;

  function save(next: BetaPreferences | null) {
    setError(null);
    startTransition(async () => {
      try {
        const result = await saveBetaSettings(userId, next);
        if (result.error) {
          setError(result.error);
          return;
        }
      } catch {
        setError("Couldn’t reach the server. Check your connection and try again.");
        return;
      }
      setConfirmReset(false);
      if (typeof BroadcastChannel !== "undefined") {
        const channel = new BroadcastChannel("cirkit:beta");
        channel.postMessage("refresh");
        channel.close();
      }
    });
  }

  function renderOptionGroup(
    label: string,
    items: ReadonlyArray<readonly [string, string, string]>,
  ) {
    return (
      <div className="cb-beta-group">
        <p className="cb-beta-group-title">{label}</p>
        {items.map(([id, title, description]) => (
          <label key={id} className="cb-settings-row cb-beta-option-row">
            <span className="cb-settings-row-info">
              <span className="cb-settings-row-label">{title}</span>
              <span className="cb-settings-row-desc">
                {disabledBoardIds.includes(id) ? "Unavailable on this deployment." : description}
              </span>
            </span>
            <input
              type="checkbox"
              className="cb-settings-checkbox"
              checked={!disabledBoardIds.includes(id) && options.includes(id)}
              disabled={pending || disabledBoardIds.includes(id)}
              onChange={(event) =>
                save({
                  enabled,
                  options: event.target.checked
                    ? [...options, id]
                    : options.filter((option) => option !== id),
                })
              }
            />
          </label>
        ))}
      </div>
    );
  }

  return (
    <section className="cb-settings-section" aria-labelledby="beta-heading">
      <div className="cb-settings-section-head">
        <h2 id="beta-heading">Beta features</h2>
        <span className="cb-settings-section-note">
          {enabled ? `${activeCount} of ${betaOptions.length} active` : "Synced to your account"}
        </span>
      </div>

      <div className="cb-settings-card cb-beta">
        <div className="cb-settings-row">
          <div className="cb-settings-row-info">
            <span id="beta-title" className="cb-settings-row-label">
              Test as a beta user
            </span>
            <p className="cb-settings-row-desc">
              Try experimental components and editor features. Your choices follow your account
              across devices.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            className="cb-settings-switch"
            aria-labelledby="beta-title"
            aria-checked={enabled}
            aria-controls="beta-options"
            disabled={pending}
            onClick={() => save({ enabled: !enabled, options })}
          />
        </div>

        <div id="beta-options" className="cb-beta-options" hidden={!enabled}>
          {renderOptionGroup("Experimental components", componentOptions)}
          {renderOptionGroup("Editor behavior", behaviorOptions)}
        </div>

        {(settings || pending || error) && (
          <div className="cb-settings-footer-row">
            <div className="cb-settings-footer-status">
              {pending && (
                <span className="cb-settings-status" role="status">
                  Saving…
                </span>
              )}
              {error && (
                <span className="cb-settings-error-text" role="alert">
                  {error}
                </span>
              )}
            </div>

            {settings && (
              <div className="cb-beta-reset">
                {confirmReset ? (
                  <>
                    <span>Turn off beta testing and delete saved choices?</span>
                    <button
                      type="button"
                      className="cb-settings-btn"
                      disabled={pending}
                      onClick={() => setConfirmReset(false)}
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      className="cb-settings-btn cb-settings-btn-danger"
                      disabled={pending}
                      onClick={() => save(null)}
                    >
                      Delete settings
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    className="cb-settings-btn"
                    disabled={pending}
                    onClick={() => setConfirmReset(true)}
                  >
                    Reset beta settings
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
