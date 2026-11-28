import { useEffect, useState, type FormEvent } from 'react';
import { useAi } from '../../services/ai/AiProvider';
import { useAppStore } from '../../state/AppStore';
import type { ToneOption } from '../../types';
import { Avatar } from '../Avatar';
import { CloseIcon, PlusIcon, ShuffleIcon } from '../Icons';
import { PolicyPanel } from '../PolicyPanel';

const TONES: { id: ToneOption; label: string }[] = [
  { id: 'plain', label: 'Plain & direct' },
  { id: 'formal', label: 'Formal' },
  { id: 'warm', label: 'Warm' },
];

export function RulesPanel() {
  const ai = useAi();
  const {
    assistant,
    setAssistant,
    randomizeAssistantAvatar,
    policy,
    setPolicy,
    isOffline,
    setSimulatedOffline,
    showToast,
  } = useAppStore();

  const [nameInput, setNameInput] = useState(assistant.name);
  const [toneInput, setToneInput] = useState<ToneOption>(assistant.tone);
  const [newRule, setNewRule] = useState('');
  const [tonePreview, setTonePreview] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);

  useEffect(() => {
    setNameInput(assistant.name);
    setToneInput(assistant.tone);
    setNameError(null);
  }, [assistant.name, assistant.tone]);

  useEffect(() => {
    let active = true;
    void ai.draftToneSample(toneInput, assistant.alwaysDo).then((sample) => {
      if (active) setTonePreview(sample);
    });
    return () => {
      active = false;
    };
  }, [ai, toneInput, assistant.alwaysDo]);

  const handleSaveProfile = (e: FormEvent) => {
    e.preventDefault();
    if (!nameInput.trim()) {
      setNameError('Enter a name for your assistant.');
      return;
    }
    setNameError(null);
    setAssistant({ ...assistant, name: nameInput.trim(), tone: toneInput });
    showToast({ message: `Saved settings for ${nameInput.trim()}.` });
  };

  const handleAddRule = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newRule.trim();
    if (!trimmed) return;
    setAssistant({ ...assistant, alwaysDo: [...assistant.alwaysDo, trimmed] });
    setNewRule('');
    showToast({ message: 'Added instruction for your assistant.' });
  };

  const handleRemoveRule = (index: number) => {
    setAssistant({
      ...assistant,
      alwaysDo: assistant.alwaysDo.filter((_, i) => i !== index),
    });
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h2 className="astryx-heading-2 text-ink">Say how your assistant answers</h2>
        <p className="astryx-supporting">
          Choose where questions run and how it writes. Changes apply to your next question.
        </p>
      </div>

      <PolicyPanel
        policy={policy}
        onChange={(next) => {
          setPolicy(next);
          showToast({ message: 'Routing rules updated.' });
        }}
      />

      {/* No-code Assistant Name & Tone */}
      <form
        onSubmit={handleSaveProfile}
        className="space-y-4 pt-5 border-t border-hairline"
        noValidate
      >
        <div className="space-y-0.5">
          <h3 className="text-sm font-semibold text-ink">Assistant voice</h3>
          <p className="text-xs text-muted">Pick a name, avatar, and writing style for your team.</p>
        </div>

        <div className="flex items-center justify-between gap-3 rounded-xl border border-hairline bg-subtle/60 p-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Avatar
              name={nameInput.trim() || assistant.name}
              size="lg"
              tone="assistant"
              seed={assistant.avatarSeed}
              status={isOffline ? 'offline' : 'online'}
            />
            <div className="min-w-0">
              <p className="text-sm font-medium text-ink truncate" translate="no">
                {nameInput.trim() || assistant.name}
              </p>
              <p className="text-xs text-muted">Pixel assistant avatar</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              randomizeAssistantAvatar();
              showToast({ message: `Generated a new avatar for ${assistant.name}.` });
            }}
            className="btn-secondary min-h-[34px] py-1 px-2.5 text-xs shrink-0"
          >
            <ShuffleIcon size={13} />
            <span>Randomize</span>
          </button>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="sp-assistant-name" className="block text-xs font-medium text-muted">
            Assistant name
          </label>
          <input
            id="sp-assistant-name"
            name="assistantName"
            type="text"
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
            placeholder="e.g. Ada…"
            className="inset-well w-full min-h-[38px] px-3 text-sm placeholder:text-smoke"
          />
          {nameError && <p className="text-xs text-danger font-medium">{nameError}</p>}
        </div>

        <fieldset className="space-y-1.5">
          <legend className="text-xs font-medium text-muted">Writing tone</legend>
          <div
            role="radiogroup"
            aria-label="Writing tone"
            className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-subtle border border-hairline"
          >
            {TONES.map((t) => {
              const active = toneInput === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setToneInput(t.id)}
                  className={`btn-press min-h-[34px] px-1.5 rounded-lg text-xs cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-accent text-accent-ink font-semibold'
                      : 'bg-transparent text-muted hover:text-ink font-medium'
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>
        </fieldset>

        {tonePreview && (
          <div
            aria-live="polite"
            className="rounded-xl border border-hairline bg-subtle/70 p-3 space-y-1"
          >
            <p className="text-[11px] font-mono text-smoke">
              Live sample reply from {nameInput.trim() || assistant.name}
            </p>
            <p className="text-xs text-ink leading-relaxed">{tonePreview}</p>
          </div>
        )}

        <button type="submit" className="btn-primary w-full text-xs min-h-[38px]">
          Save assistant voice
        </button>
      </form>

      {/* No-code Plain-English Guardrails ("Always do") */}
      <div className="space-y-3 pt-5 border-t border-hairline">
        <div className="space-y-0.5">
          <h3 className="text-sm font-semibold text-ink">
            Instructions for <span translate="no">{assistant.name}</span>
          </h3>
          <p className="text-xs text-muted">
            Write plain-English habits your assistant should follow on every answer.
          </p>
        </div>

        <ul className="divide-y divide-hairline border-t border-hairline">
          {assistant.alwaysDo.map((rule, idx) => (
            <li key={`${rule}-${idx}`} className="py-2.5 flex items-start justify-between gap-2">
              <span className="text-xs text-ink leading-relaxed">{rule}</span>
              <button
                type="button"
                onClick={() => handleRemoveRule(idx)}
                aria-label={`Remove instruction: ${rule}`}
                className="btn-press inline-flex items-center justify-center h-7 w-7 rounded-lg text-muted hover:text-danger hover:bg-ember-hush bg-transparent border-0 cursor-pointer shrink-0"
              >
                <CloseIcon size={13} />
              </button>
            </li>
          ))}
        </ul>

        <form onSubmit={handleAddRule} className="relative flex gap-1.5">
          <label htmlFor="sp-new-rule" className="sr-only">
            Add an instruction
          </label>
          <input
            id="sp-new-rule"
            type="text"
            value={newRule}
            onChange={(e) => setNewRule(e.target.value)}
            placeholder="e.g. Always mention minimum weight…"
            className="inset-well flex-1 min-w-0 min-h-[38px] px-3 text-xs placeholder:text-smoke"
          />
          <button type="submit" className="btn-secondary min-h-[38px] px-3 text-xs shrink-0">
            <PlusIcon size={13} />
            <span>Add</span>
          </button>
        </form>
      </div>

      {/* Offline Test Toggle */}
      <div className="pt-5 border-t border-hairline flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-ink">Test offline mode</p>
          <p className="text-xs text-muted">See how local answers work without internet.</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={isOffline}
          aria-label="Test offline mode"
          onClick={() => setSimulatedOffline(!isOffline)}
          className="btn-press inline-flex items-center justify-center min-h-[40px] min-w-[40px] bg-transparent border-0 cursor-pointer shrink-0"
        >
          <span
            aria-hidden="true"
            className={`relative inline-flex h-5 w-9 items-center rounded-full border transition-colors ${
              isOffline ? 'bg-accent border-accent' : 'bg-graphite border-edge'
            }`}
          >
            <span
              className={`inline-block h-3.5 w-3.5 rounded-full transition-transform ${
                isOffline ? 'translate-x-4 bg-accent-ink' : 'translate-x-0.5 bg-surface'
              }`}
            />
          </span>
        </button>
      </div>
    </div>
  );
}
