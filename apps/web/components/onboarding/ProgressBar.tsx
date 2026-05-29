import { cn } from '@/lib/utils';

interface ProgressBarProps {
  step: number;
  totalSteps: number;
}

export function ProgressBar({ step, totalSteps }: ProgressBarProps) {
  const percent = (step / totalSteps) * 100;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex justify-between text-xs text-slate-500">
        <span>Step {step} of {totalSteps}</span>
        <span>{Math.round(percent)}%</span>
      </div>
      <div className="h-1 w-full bg-slate-800 rounded-full overflow-hidden">
        <div
          className="h-full bg-indigo-500 rounded-full transition-all duration-500 ease-out"
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}

interface StepWrapperProps {
  step: number;
  totalSteps: number;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}

export function StepWrapper({
  step,
  totalSteps,
  title,
  subtitle,
  children,
}: StepWrapperProps) {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <div className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-indigo-600 mb-1">
          <span className="text-white font-bold">W</span>
        </div>
        <ProgressBar step={step} totalSteps={totalSteps} />
      </div>

      <div>
        <h1 className="text-xl font-bold text-white">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-400">{subtitle}</p>}
      </div>

      {children}
    </div>
  );
}

export function OptionCard({
  label,
  value,
  selected,
  onClick,
}: {
  label: string;
  value: string;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'flex items-center gap-3 w-full p-3.5 rounded-xl border text-sm font-medium transition-colors text-left',
        selected
          ? 'border-indigo-500 bg-indigo-950 text-indigo-200'
          : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-600'
      )}
    >
      <div
        className={cn(
          'w-4 h-4 rounded-full border-2 flex-shrink-0',
          selected ? 'border-indigo-500 bg-indigo-500' : 'border-slate-600'
        )}
      />
      {label}
    </button>
  );
}
