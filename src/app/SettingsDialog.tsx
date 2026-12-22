import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Modal } from './Modal';
import { Icon } from './icons';
import { DEFAULT_SETTINGS, FONTS, THEMES, contrast, useSettings, type Settings } from './settings';
import { announce, useStore } from './store';
import { tryVoice } from '@/features/comments/speech';

type Key = keyof Settings;
type RangeKey = 'commentScale' | 'lineHeight' | 'letterSpacing' | 'wordSpacing' | 'lensZoom' | 'lensSize' | 'speechRate';

/** Choices side by side, all visible. */
function Seg<K extends Key>({ k, label, options }: { k: K; label: string; options: readonly (readonly [Settings[K], string])[] }) {
  const s = useSettings();
  return (
    <div className="srow">
      <span id={`lbl-${k}`}>{label}</span>
      <div className="seg" role="group" aria-labelledby={`lbl-${k}`}>
        {options.map(([v, l]) => (
          <button key={String(v)} type="button" aria-pressed={s[k] === v} onClick={() => s.set({ [k]: v } as Partial<Settings>)}>{l}</button>
        ))}
      </div>
    </div>
  );
}

/** A slider with its value, and a reset once it differs from the default. The reset keeps its place while
    hidden, so the slider never changes width under the pointer. */
function Range({ k, label, min, max, step, show }: { k: RangeKey; label: string; min: number; max: number; step: number; show: (v: number) => string }) {
  const s = useSettings();
  const v = s[k];
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="srow range">
      <label htmlFor={`set-${k}`}>{label}</label>
      <input ref={input} id={`set-${k}`} type="range" style={{ '--fill': `${((v - min) / (max - min)) * 100}%` } as CSSProperties} min={min} max={max} step={step} value={v} aria-valuetext={show(v)} onChange={(e) => s.set({ [k]: +e.target.value })} />
      <span className="val num">{show(v)}</span>
      <button type="button" className="icon-btn" aria-label={`Reset ${label.toLowerCase()}`} title={`Reset to ${show(DEFAULT_SETTINGS[k])}`}
        style={{ visibility: v === DEFAULT_SETTINGS[k] ? 'hidden' : undefined }}
        onClick={() => { s.set({ [k]: DEFAULT_SETTINGS[k] }); input.current?.focus(); }}>
        <Icon name="reset" />
      </button>
    </div>
  );
}

function Pick({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return <div className="srow"><label htmlFor={id}>{label}</label>{children}</div>;
}

function useVoices() {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  useEffect(() => {
    const s = globalThis.speechSynthesis;
    if (!s) return;
    const fill = () => setVoices(s.getVoices().slice().sort((a, b) => a.lang.localeCompare(b.lang) || a.name.localeCompare(b.name)));
    fill();
    s.addEventListener('voiceschanged', fill);
    return () => s.removeEventListener('voiceschanged', fill);
  }, []);
  return voices;
}

export function SettingsDialog() {
  const s = useSettings();
  const voices = useVoices();
  const check = (k: 'showCrops' | 'singleKeys', label: string) => (
    <label className="check"><input type="checkbox" checked={s[k]} onChange={(e) => s.set({ [k]: e.target.checked })} /> {label}</label>
  );
  const c1 = contrast(s.customFg, s.customBg), c2 = contrast(s.customAccent, s.customBg);
  const em = (v: number) => `${v.toFixed(2)} em`;

  return (
    <Modal
      name="settings" title="Settings" className="settings"
      foot={<>
        <button type="button" className="btn ghost" onClick={() => { s.reset(); announce('Settings reset.'); }}><Icon name="reset" /> Reset all</button>
        <span className="spacer" />
        <button type="button" className="btn primary" onClick={() => useStore.setState({ dialog: null })}><Icon name="check" /> Done</button>
      </>}
    >
      <fieldset>
        <legend>Reviewer</legend>
        <Pick id="set-name" label="Your name">
          <input id="set-name" type="text" autoComplete="name" placeholder="Optional, shown on your replies in exports" value={s.name} onChange={(e) => s.set({ name: e.target.value })} />
        </Pick>
      </fieldset>

      <fieldset>
        <legend>Comment text</legend>
        <Range k="commentScale" label="Size" min={1} max={3.5} step={0.125} show={(v) => `${Math.round(v * 16)}px`} />
        <Pick id="set-font" label="Font">
          <select id="set-font" value={s.font} onChange={(e) => s.set({ font: e.target.value })}>
            {FONTS.map(([group, fonts]) => (
              <optgroup key={group} label={group}>{fonts.map(([id, l]) => <option key={id} value={id}>{l}</option>)}</optgroup>
            ))}
          </select>
        </Pick>
        <Range k="lineHeight" label="Line height" min={1.2} max={2.4} step={0.1} show={(v) => v.toFixed(1)} />
        <Range k="letterSpacing" label="Letter spacing" min={0} max={0.15} step={0.01} show={em} />
        <Range k="wordSpacing" label="Word spacing" min={0} max={0.4} step={0.02} show={em} />
        <p className="comment-preview" aria-hidden="true">The quick brown fox: 0O 1lI rn m — “Figure 3” p. 12</p>
        {check('showCrops', 'Show a picture of the page in each comment')}
        <p className="note">Browser zoom (Ctrl and +) scales the whole tool; size and spacing here change the comments only.</p>
      </fieldset>

      <fieldset>
        <legend>Comments on the page</legend>
        <Seg k="showNumbers" label="Numbers" options={[[true, 'Show'], [false, 'Hide']]} />
        <div className="page-preview" aria-hidden="true">
          A comment number can <span className="cmark on-text">1</span><span className="hl">cover the words</span> next to a highlight.
        </div>
        <p className="note">
          Either way, click highlighted text to open its comment. With numbers hidden, a note that has no highlight keeps a
          hollow ring. Press N to switch while reading.
        </p>
      </fieldset>

      <fieldset>
        <legend>Appearance</legend>
        <Seg k="theme" label="Theme" options={THEMES} />
        {s.theme === 'custom' && (
          <div className="custom-colors">
            <label>Background <input type="color" value={s.customBg} onChange={(e) => s.set({ customBg: e.target.value })} /></label>
            <label>Text <input type="color" value={s.customFg} onChange={(e) => s.set({ customFg: e.target.value })} /></label>
            <label>Accent <input type="color" value={s.customAccent} onChange={(e) => s.set({ customAccent: e.target.value })} /></label>
            <p className="note" aria-live="polite">
              Text contrast {c1.toFixed(1)}:1 {c1 >= 7 ? '(AAA)' : c1 >= 4.5 ? '(AA)' : '(below AA 4.5:1)'} · Accent {c2.toFixed(1)}:1 {c2 >= 3 ? '' : '(below 3:1)'}
            </p>
          </div>
        )}
        <Seg k="pageMode" label="PDF pages" options={[['original', 'Original'], ['theme', 'Theme colours'], ['invert', 'Inverted'], ['sepia', 'Warm']]} />
        <Seg k="motion" label="Motion" options={[['system', 'System'], ['reduce', 'Reduce'], ['full', 'Allow']]} />
      </fieldset>

      <fieldset>
        <legend>Controls</legend>
        <Seg k="targets" label="Button size" options={[['regular', 'Regular'], ['large', 'Large'], ['xl', 'Extra large']]} />
        <Seg k="buttonLabels" label="Toolbar buttons" options={[['show', 'Icon and text'], ['hide', 'Icon only']]} />
        <Seg k="focusWidth" label="Focus outline" options={[['2', 'Thin'], ['4', 'Thick'], ['6', 'Extra thick']]} />
        <Seg k="panelSide" label="Comments panel" options={[['left', 'Left'], ['right', 'Right']]} />
        {check('singleKeys', 'Single-key shortcuts (J, K, R, N, L, /, ?)')}
      </fieldset>

      <fieldset>
        <legend>Lens</legend>
        <Range k="lensZoom" label="Magnification" min={1.5} max={8} step={0.5} show={(v) => `${v}×`} />
        <Seg k="lensShape" label="Shape" options={[['circle', 'Circle'], ['square', 'Square'], ['strip', 'Wide strip']]} />
        <Range k="lensSize" label="Size" min={160} max={640} step={40} show={(v) => `${v}px`} />
      </fieldset>

      <fieldset>
        <legend>Read aloud</legend>
        <Range k="speechRate" label="Speed" min={0.6} max={2} step={0.1} show={(v) => `${v.toFixed(1)}×`} />
        <Pick id="set-voice" label="Voice">
          <select id="set-voice" value={s.voice} onChange={(e) => s.set({ voice: e.target.value })}>
            <option value="">System default</option>
            {voices.map((v) => <option key={v.voiceURI} value={v.voiceURI}>{v.name} ({v.lang}){v.localService ? '' : ', online'}</option>)}
          </select>
        </Pick>
        <div><button type="button" className="btn" onClick={tryVoice}><Icon name="volume" /> Try this voice</button></div>
      </fieldset>
    </Modal>
  );
}
