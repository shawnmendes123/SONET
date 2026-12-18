import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, ArrowRight, Check, Copy, ExternalLink, Laptop, Loader2, Radio } from "lucide-react";
import { cancelConnect, clientIdInUse, connect, startLocal } from "../../app/controller";
import { REDIRECT_URI, isValidClientId, ENV_CLIENT_ID } from "../../services/spotify/config";
import { isTauri, openExternal } from "../../services/platform";
import { useApp } from "../../stores/app";
import { useSettings } from "../../stores/settings";
import { Wordmark } from "../branding/Wordmark";
import { WindowControls } from "../navigation/TitleBar";
import { appWindow } from "../../services/platform/window";
import { Disc } from "../cd/Disc";

const fade = {
  initial: { opacity: 0, y: 14, filter: "blur(6px)" },
  animate: { opacity: 1, y: 0, filter: "blur(0px)" },
  exit: { opacity: 0, y: -10, filter: "blur(6px)" },
  transition: { duration: 0.7, ease: [0.22, 1, 0.36, 1] as const },
};

type Step = 0 | 1 | 2 | "spotify";

export function Onboarding() {
  const onboarded = useSettings((s) => s.onboarded);
  const jump = useApp((s) => s.onboardingStep);
  const [step, setStep] = useState<Step>(jump ?? (onboarded ? 2 : 0));
  const dot = step === "spotify" ? 2 : step;

  return (
    <div className="onboarding">
      <div className="ob-bar" onMouseDown={(e) => !(e.target as HTMLElement).closest("button") && void appWindow.startDragging()}>
        <div className="ob-brand" style={{ opacity: step === 0 ? 0 : 1 }}>
          <Wordmark size={13} />
        </div>
        <div className="ob-dots" aria-hidden>
          {[0, 1, 2].map((i) => (
            <span key={i} className={i === dot ? "on" : ""} />
          ))}
        </div>
        <div className="ob-win">
          <WindowControls />
        </div>
      </div>

      <AnimatePresence mode="wait">
        {step === 0 && (
          <motion.section key="s0" className="ob-step ob-hero" {...fade}>
            <div className="arc" aria-hidden />
            <Wordmark size={54} className="hero-mark" />
            <div className="eyebrow tagline">Music, Made Visible.</div>
            <button className="pill pill-ghost" onClick={() => setStep(1)}>
              Enter the experience <ArrowRight size={15} strokeWidth={1.75} className="arrow" />
            </button>
          </motion.section>
        )}

        {step === 1 && (
          <motion.section key="s1" className="ob-step ob-split" {...fade}>
            <div className="ob-copy">
              <h1 className="ob-h1">
                Your music has always
                <br />
                had something to say.
                <br />
                <em>Now you can see it.</em>
              </h1>
              <button className="pill pill-solid" onClick={() => setStep(2)}>
                Continue <ArrowRight size={15} strokeWidth={1.75} className="arrow" />
              </button>
            </div>
            <div className="ob-disc" aria-hidden>
              <div className="ob-disc-inner">
                <Disc title="Music, Made Visible" artist="SONET" spinRef={null} />
              </div>
            </div>
          </motion.section>
        )}

        {step === 2 && (
          <motion.section key="s2" className="ob-step ob-connect" {...fade}>
            <Choose onSpotify={() => setStep("spotify")} />
          </motion.section>
        )}

        {step === "spotify" && (
          <motion.section key="sp" className="ob-step ob-connect" {...fade}>
            <SpotifyConnect onBack={() => setStep(2)} />
          </motion.section>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* How should SONET listen?                                            */
/* ------------------------------------------------------------------ */

function Choose({ onSpotify }: { onSpotify: () => void }) {
  const localAvailable = useApp((s) => s.localAvailable);
  return (
    <div className="choose">
      <div className="eyebrow">Let the music speak</div>
      <h1 className="ob-h1 small">How should SONET listen?</h1>
      <div className="choices">
        <button className="choice primary" disabled={!localAvailable} onClick={() => startLocal()}>
          <span className="choice-icon">
            <Laptop size={20} strokeWidth={1.5} />
          </span>
          <span className="choice-title">
            This computer <span className="badge">Instant</span>
          </span>
          <span className="choice-body">
            No login. Follows what's playing on this computer: Spotify, Apple Music{/Mac/.test(navigator.userAgent) ? "" : ", YouTube Music and more"}. Works with free Spotify too.
          </span>
          <span className="choice-cta">
            {localAvailable ? "Start listening" : "Available on Windows and Mac"} <ArrowRight size={14} />
          </span>
        </button>
        <button className="choice" onClick={onSpotify}>
          <span className="choice-icon">
            <Radio size={20} strokeWidth={1.5} />
          </span>
          <span className="choice-title">My Spotify account</span>
          <span className="choice-body">
            Follows your phone and speakers too, with full playback controls. Needs Spotify Premium and a one-time, five-minute setup.
          </span>
          <span className="choice-cta">
            Set up Spotify <ArrowRight size={14} />
          </span>
        </button>
      </div>
      <p className="ob-note">You can switch any time in Settings → Listening.</p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Spotify: direct connect, or the guided bring-your-own Client ID     */
/* ------------------------------------------------------------------ */

const DASHBOARD = "https://developer.spotify.com/dashboard";

function SpotifyConnect({ onBack }: { onBack: () => void }) {
  const auth = useApp((s) => s.auth);
  const authError = useApp((s) => s.authError);
  const stored = useSettings((s) => s.clientId);
  const [draft, setDraft] = useState(stored);
  const [copied, setCopied] = useState(false);
  const builtIn = !!ENV_CLIENT_ID;
  const id = builtIn ? clientIdInUse() : draft.trim();
  const valid = isValidClientId(id);
  const connecting = auth === "connecting";

  const go = () => {
    if (!builtIn) useSettings.getState().set("clientId", draft.trim());
    void connect();
  };
  const copy = () => {
    void navigator.clipboard.writeText(REDIRECT_URI);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className={`connect ${builtIn ? "" : "wizard"}`}>
      <button className="back link" onClick={onBack} disabled={connecting}>
        <ArrowLeft size={13} /> Back
      </button>
      <div className="eyebrow">Spotify</div>
      <h1 className="ob-h1 small">{builtIn ? "Enter the experience." : "Connect your Spotify."}</h1>

      {builtIn ? (
        <p className="ob-body">SONET reads what's playing on your Spotify account — never your audio — and lights it up with time-synced lyrics.</p>
      ) : (
        <>
          <p className="ob-body">
            Spotify asks each listener to create a free “app key” once. It takes about five minutes, and you'll need your <b>Premium</b> account.
          </p>
          <ol className="steps">
            <li>
              <span className="n">1</span>
              <div>
                <div className="st">Open Spotify's developer dashboard</div>
                <div className="sd">Log in with your Premium account and accept the terms if asked.</div>
                <button className="pill pill-ghost tiny" onClick={() => void openExternal(DASHBOARD)}>
                  Open dashboard <ExternalLink size={12} />
                </button>
              </div>
            </li>
            <li>
              <span className="n">2</span>
              <div>
                <div className="st">Click “Create app”</div>
                <div className="sd">Name it SONET and write anything as the description.</div>
              </div>
            </li>
            <li>
              <span className="n">3</span>
              <div>
                <div className="st">Add this Redirect URI, then click Add</div>
                <button className="copy-row" onClick={copy}>
                  <code>{REDIRECT_URI}</code>
                  <span>{copied ? <Check size={13} /> : <Copy size={13} />}</span>
                  <span className="copy-label">{copied ? "Copied" : "Copy"}</span>
                </button>
              </div>
            </li>
            <li>
              <span className="n">4</span>
              <div>
                <div className="st">Tick the agreement and click Save</div>
                <div className="sd">You'll land on your app's page. Copy the Client ID shown there.</div>
              </div>
            </li>
            <li>
              <span className="n">5</span>
              <div className="grow">
                <div className="st">Paste your Client ID</div>
                <input
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="e.g. 3f9c1a…  (32 letters and numbers)"
                  spellCheck={false}
                  autoComplete="off"
                  disabled={connecting}
                  aria-label="Spotify Client ID"
                />
                {draft.trim() && !valid && <div className="hint warn">That doesn't look like a Client ID — it's exactly 32 letters and numbers.</div>}
              </div>
            </li>
          </ol>
        </>
      )}

      <div className="connect-actions">
        {connecting ? (
          <>
            <div className="waiting">
              <Loader2 size={15} className="spin" /> Waiting for Spotify in your browser…
            </div>
            <button className="link" onClick={cancelConnect}>
              Cancel
            </button>
          </>
        ) : (
          <button className="pill pill-solid wide" disabled={!valid} onClick={go}>
            <SpotifyGlyph /> CONNECT WITH SPOTIFY
          </button>
        )}
      </div>

      {authError && !connecting && <p className="ob-error">{authError}</p>}

      {!builtIn && (
        <details className="trouble">
          <summary>Something not working?</summary>
          <ul>
            <li>
              <b>“Upgrade to Premium” on the dashboard</b> — you're logged in with a free account. Log out and use your Premium one.
            </li>
            <li>
              <b>“INVALID_CLIENT: Invalid redirect URI”</b> — the Redirect URI must match exactly. Use the Copy button above; <code>localhost</code> won't work.
            </li>
            <li>
              <b>Connected, but nothing shows</b> — in your app, open User Management and add the email of the Spotify account you signed in with.
            </li>
            <li>
              <b>Too much hassle?</b> Go back and choose “This computer” — no setup at all.
            </li>
          </ul>
        </details>
      )}
      {!isTauri() && <p className="ob-note">Sign-in works inside the SONET desktop app.</p>}
    </div>
  );
}

/** Neutral "connect" glyph (three arcs) — not the Spotify logo. */
function SpotifyGlyph() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <path d="M6 9.5c4-1.3 8.5-.9 12 1" />
      <path d="M7 13c3.2-1 6.6-.6 9.5.9" />
      <path d="M8 16.3c2.4-.7 4.8-.4 7 .7" />
    </svg>
  );
}
