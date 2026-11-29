import { BuildingIcon, FileIcon } from './Icons';
import { SCENARIOS, type ScenarioId } from '../scenarios';
import { SiteFooter } from './SiteFooter';

interface ScenarioPickerProps {
  onChoose: (id: ScenarioId) => void;
  onTrySample: () => void;
}

const ICONS: Record<ScenarioId, typeof BuildingIcon> = {
  business: BuildingIcon,
  personal: FileIcon,
};

export function ScenarioPicker({ onChoose, onTrySample }: ScenarioPickerProps) {
  return (
    <>
      <main className="chat-scroll relative px-4 sm:px-6 py-8 flex flex-col">
        <div className="max-w-[660px] w-full mx-auto my-auto space-y-8">
          <div className="text-center space-y-2">
            <h1 className="allo-display text-ink">How will you use Plugdin?</h1>
            <p className="text-sm text-muted max-w-[54ch] mx-auto leading-relaxed">
              Pick a use case to get started. You can switch later. All answers still run through Firebase AI Logic,
              on this device when it can, or in the cloud when you allow it.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {(['business', 'personal'] as const).map((id) => {
              const spec = SCENARIOS[id];
              const Icon = ICONS[id];
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onChoose(id)}
                  className="btn-press text-left rounded-2xl border border-hairline bg-subtle/70 hover:bg-subtle hover:border-edge px-5 py-5 space-y-3 cursor-pointer min-h-[44px]"
                >
                  <span className="inline-flex items-center justify-center h-9 w-9 rounded-full border border-hairline bg-surface text-muted">
                    <Icon size={16} />
                  </span>
                  <span className="block space-y-1">
                    <span className="block text-base font-semibold text-ink">{spec.title}</span>
                    <span className="block text-sm text-muted leading-relaxed">{spec.blurb}</span>
                  </span>
                </button>
              );
            })}
          </div>

          <p className="text-center">
            <button
              type="button"
              onClick={onTrySample}
              className="footer-link btn-press text-xs text-smoke hover:text-ink bg-transparent border-0 p-0 min-h-[28px] cursor-pointer"
            >
              Try a sample
            </button>
          </p>
        </div>
        <SiteFooter />
      </main>
    </>
  );
}
