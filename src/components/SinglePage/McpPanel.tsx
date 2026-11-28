import { useState, type FormEvent } from 'react';
import { useAi } from '../../services/ai/AiProvider';
import type { Origin } from '../../services/ai/types';
import { useAppStore } from '../../state/AppStore';
import { formatDuration } from '../../utils/format';
import { CheckIcon, CopyIcon } from '../Icons';
import { OriginBadge } from '../OriginBadge';
import { downloadBundle, exportBlockedReason } from '../../mcp/buildBundle';

const TOOL_LABELS: Record<string, { title: string; subtitle: string }> = {
  calculate_lane_quote: {
    title: 'Calculate freight quote',
    subtitle: 'Instant Naira quote from Lagos by destination and cargo weight.',
  },
  check_waybill_status: {
    title: 'Check waybill status',
    subtitle: 'Look up the latest checkpoint and ETA for an Okafor waybill.',
  },
};

const DESTINATIONS = ['Abuja', 'Ibadan', 'Port Harcourt'] as const;

function formatResultKey(key: string): string {
  return key
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/_/g, ' ')
    .replace(/^\w/, (c) => c.toUpperCase());
}

export function McpPanel() {
  const ai = useAi();
  const { assistant, customTools, showToast, documents, policy } = useAppStore();
  const exportBlocked = exportBlockedReason(policy);

  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [selectedTool, setSelectedTool] = useState(customTools[0]?.name ?? '');
  const activeTool = customTools.find((t) => t.name === selectedTool) ?? customTools[0];

  // Friendly no-code form state for the built-in tools
  const [destination, setDestination] = useState<string>('Abuja');
  const [weightKg, setWeightKg] = useState<string>('620');
  const [express, setExpress] = useState<boolean>(false);
  const [waybillId, setWaybillId] = useState<string>('OKF-40821');

  // Optional raw JSON editor mode for power developers
  const [rawJsonMode, setRawJsonMode] = useState(false);
  const [argsText, setArgsText] = useState(activeTool?.sampleArgs ?? '{}');
  const [argsError, setArgsError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [showRawResult, setShowRawResult] = useState(false);
  const [toolResult, setToolResult] = useState<{
    origin: Origin;
    output: unknown;
    durationMs: number;
  } | null>(null);


  const copyText = async (id: string, text: string, notice?: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Ignore sandbox clipboard restriction
    }
    setCopiedId(id);
    if (notice) showToast({ message: notice });
    window.setTimeout(() => setCopiedId((c) => (c === id ? null : c)), 2000);
  };

  const handleSelectTool = (toolName: string) => {
    setSelectedTool(toolName);
    const next = customTools.find((t) => t.name === toolName);
    setArgsText(next?.sampleArgs ?? '{}');
    setArgsError(null);
    setToolResult(null);
  };

  const buildPayload = (): { ok: true; value: unknown } | { ok: false; error: string } => {
    if (rawJsonMode) {
      try {
        return { ok: true, value: JSON.parse(argsText) };
      } catch {
        return { ok: false, error: 'Check your JSON formatting and try again.' };
      }
    }

    if (activeTool?.name === 'calculate_lane_quote') {
      const parsedWeight = Number(weightKg);
      if (!Number.isFinite(parsedWeight) || parsedWeight <= 0) {
        return { ok: false, error: 'Enter a cargo weight above 0 kg.' };
      }
      return {
        ok: true,
        value: { destination, weightKg: parsedWeight, express },
      };
    }

    if (activeTool?.name === 'check_waybill_status') {
      if (!waybillId.trim()) {
        return { ok: false, error: 'Enter a waybill number such as OKF-40821.' };
      }
      return { ok: true, value: { waybillId: waybillId.trim() } };
    }

    try {
      return { ok: true, value: JSON.parse(argsText) };
    } catch {
      return { ok: false, error: 'Check your JSON formatting and try again.' };
    }
  };

  const handleRunTool = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeTool) return;
    const payload = buildPayload();
    if (!payload.ok) {
      setArgsError(payload.error);
      return;
    }
    setArgsError(null);
    setRunning(true);
    try {
      const res = await ai.runTool(activeTool.name, payload.value, {
        handlerType: activeTool.handlerType,
        webhookUrl: activeTool.webhookUrl,
      });
      setToolResult(res);
    } finally {
      setRunning(false);
    }
  };

  const resultEntries =
    toolResult && toolResult.output && typeof toolResult.output === 'object' && !Array.isArray(toolResult.output)
      ? Object.entries(toolResult.output as Record<string, unknown>)
      : null;

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h2 className="astryx-heading-2 text-ink">Use <span translate="no">{assistant.name}</span> in your other apps</h2>
        <p className="astryx-supporting">
          Connect Claude Desktop, Cursor or VS Code to your files. Confidential files are never included.
        </p>
      </div>

      {/* Step 1: Hosted MCP (not live yet) */}
      <section aria-labelledby="mcp-step-1" className="space-y-3">
        <h3 id="mcp-step-1" className="text-sm font-semibold text-ink">
          1. Hosted MCP: coming soon
        </h3>
        <div className="rounded-xl border border-hairline bg-subtle/70 p-3">
          <p className="text-xs text-muted leading-relaxed">
            A hosted link isn’t live yet. Step 4 works today.
          </p>
        </div>
      </section>

      {/* Step 2: Visual No-Code Tool Tester */}
      <form
        onSubmit={handleRunTool}
        className="space-y-3.5 pt-5 border-t border-hairline"
        noValidate
      >
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="text-sm font-semibold text-ink">2. Try a tool here</h3>
          <button
            type="button"
            onClick={() => {
              setRawJsonMode((r) => !r);
              setArgsError(null);
            }}
            className="btn-press text-xs link-inline bg-transparent border-0 cursor-pointer"
          >
            {rawJsonMode ? 'Use simple form' : 'Edit raw JSON'}
          </button>
        </div>

        {/* Visual Tool Cards */}
        <div className="space-y-1.5" role="radiogroup" aria-label="Choose a tool to test">
          {customTools.map((tool) => {
            const active = activeTool?.name === tool.name;
            const meta = TOOL_LABELS[tool.name] ?? {
              title: tool.name,
              subtitle: tool.description,
            };
            return (
              <button
                key={tool.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => handleSelectTool(tool.name)}
                className={`btn-press w-full text-left rounded-xl border p-3 cursor-pointer space-y-0.5 ${
                  active
                    ? 'bg-subtle border-accent'
                    : 'bg-surface border-hairline hover:border-edge'
                }`}
              >
                <p className="text-sm font-semibold text-ink">{meta.title}</p>
                <p className="text-xs text-muted leading-snug">{meta.subtitle}</p>
              </button>
            );
          })}
        </div>

        {/* Simple No-Code Form Inputs (or Optional Raw JSON) */}
        {rawJsonMode ? (
          <div className="space-y-1">
            <label htmlFor="sp-tool-args" className="block text-xs font-medium text-muted">
              JSON arguments
            </label>
            <textarea
              id="sp-tool-args"
              name="toolArgs"
              rows={4}
              spellCheck={false}
              value={argsText}
              onChange={(e) => setArgsText(e.target.value)}
              className="inset-well w-full p-2.5 font-mono text-xs"
            />
          </div>
        ) : activeTool?.name === 'calculate_lane_quote' ? (
          <div className="space-y-3 rounded-xl border border-hairline bg-subtle/60 p-3">
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-muted">Destination from Lagos</p>
              <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-surface border border-hairline">
                {DESTINATIONS.map((city) => {
                  const active = destination === city;
                  return (
                    <button
                      key={city}
                      type="button"
                      onClick={() => setDestination(city)}
                      className={`btn-press min-h-[32px] px-1.5 rounded-md text-xs cursor-pointer truncate ${
                        active
                          ? 'bg-accent text-accent-ink font-semibold'
                          : 'bg-transparent text-muted hover:text-ink font-medium'
                      }`}
                    >
                      {city}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div className="flex-1 space-y-1">
                <label htmlFor="tool-weight" className="block text-xs font-medium text-muted">
                  Cargo weight (kg)
                </label>
                <input
                  id="tool-weight"
                  type="number"
                  min={1}
                  inputMode="numeric"
                  value={weightKg}
                  onChange={(e) => setWeightKg(e.target.value)}
                  className="inset-well w-full min-h-[36px] px-2.5 text-sm font-mono tabular-nums"
                />
              </div>

              <div className="pt-5 shrink-0">
                <button
                  type="button"
                  role="switch"
                  aria-checked={express}
                  onClick={() => setExpress((v) => !v)}
                  className={`btn-press min-h-[36px] px-3 rounded-lg border text-xs font-medium cursor-pointer ${
                    express
                      ? 'bg-accent text-accent-ink border-accent'
                      : 'bg-surface text-muted border-hairline hover:text-ink'
                  }`}
                >
                  Express {express ? 'On' : 'Off'}
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-1.5 rounded-xl border border-hairline bg-subtle/60 p-3">
            <label htmlFor="tool-waybill" className="block text-xs font-medium text-muted">
              Waybill number
            </label>
            <input
              id="tool-waybill"
              type="text"
              value={waybillId}
              onChange={(e) => setWaybillId(e.target.value)}
              placeholder="OKF-40821"
              className="inset-well w-full min-h-[38px] px-3 text-sm font-mono"
            />
          </div>
        )}

        {argsError && <p className="text-xs text-danger font-medium">{argsError}</p>}

        <button type="submit" disabled={running} className="btn-primary w-full text-xs min-h-[38px]">
          {running ? 'Running tool…' : 'Run tool now'}
        </button>

        {toolResult && (
          <div
            aria-live="polite"
            className="rounded-xl border border-hairline bg-subtle/70 p-3 space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <OriginBadge origin={toolResult.origin} />
              <div className="flex items-center gap-2 text-xs font-mono text-smoke">
                <span className="tabular-nums">{formatDuration(toolResult.durationMs)}</span>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => setShowRawResult((s) => !s)}
                  className="btn-press font-sans text-xs link-inline bg-transparent border-0 cursor-pointer"
                >
                  {showRawResult ? 'Readable' : 'Raw JSON'}
                </button>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() =>
                    void copyText(
                      'tool-result',
                      JSON.stringify(toolResult.output, null, 2),
                      'Copied tool output.'
                    )
                  }
                  className="btn-press inline-flex items-center gap-1 font-sans text-xs link-inline bg-transparent border-0 cursor-pointer"
                >
                  {copiedId === 'tool-result' ? <CheckIcon size={12} /> : <CopyIcon size={12} />}
                  <span>{copiedId === 'tool-result' ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
            </div>

            {showRawResult || !resultEntries ? (
              <pre
                translate="no"
                className="rounded-lg border border-hairline bg-surface p-2.5 font-mono text-[11px] text-ink overflow-x-auto"
              >
                {JSON.stringify(toolResult.output, null, 2)}
              </pre>
            ) : (
              <dl className="divide-y divide-hairline border-t border-hairline text-xs">
                {resultEntries.map(([k, v]) => (
                  <div key={k} className="py-1.5 flex items-baseline justify-between gap-3">
                    <dt className="text-muted shrink-0">{formatResultKey(k)}</dt>
                    <dd className="font-mono text-ink text-right break-words tabular-nums">
                      {typeof v === 'object' ? JSON.stringify(v) : String(v)}
                    </dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
        )}
      </form>

      {/* Step 3: Access keys (not live yet) */}
      <section aria-labelledby="mcp-keys-heading" className="space-y-3 pt-5 border-t border-hairline">
        <h3 id="mcp-keys-heading" className="text-sm font-semibold text-ink">
          3. Access keys: coming soon
        </h3>
        <div className="rounded-xl border border-hairline bg-subtle/70 p-3">
          <p className="text-xs text-muted leading-relaxed">
            Keys belong to the hosted link in step 1, which isn’t live yet. The local server in step 4 needs none.
          </p>
        </div>
      </section>

      {/* Step 4: Local server download */}
      <section id="mcp-local" aria-labelledby="mcp-local-heading" className="space-y-3 pt-5 border-t border-hairline">
        <div className="space-y-0.5">
          <h3 id="mcp-local-heading" className="text-sm font-semibold text-ink">
            4. Download the local server
          </h3>
          <p className="text-xs text-muted leading-relaxed">
            One zip, no sign-in. Your MCP app talks to it on your own computer.
          </p>
        </div>
        <button
          type="button"
          disabled={exportBlocked !== null}
          onClick={() => {
            const sum = downloadBundle({ assistant, documents, policy, customTools });
            showToast({
              message: `Downloaded ${sum.zipName}: ${sum.files} file${sum.files === 1 ? '' : 's'}${
                sum.withheldConfidential ? `, ${sum.withheldConfidential} Confidential withheld` : ''
              }.`,
            });
          }}
          className="btn-primary w-full min-h-[38px] text-xs disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <span>Download local MCP server (.zip)</span>
        </button>
        {exportBlocked ? (
          <p role="status" className="text-xs text-muted leading-relaxed">
            {exportBlocked}
          </p>
        ) : (
          <p className="text-xs text-muted leading-relaxed">
            Needs Node.js 18 or newer. Includes setup files for Claude Desktop, Cursor and VS Code.
          </p>
        )}
      </section>
    </div>
  );
}
