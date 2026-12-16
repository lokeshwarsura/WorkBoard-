import { Layers } from 'lucide-react';
import StatusBadge from '../components/common/StatusBadge';

export default function ModulePlaceholderPage({ title, phase, description }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-8 shadow-sm">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
            <Layers className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-semibold text-slate-900">{title}</h1>
            <p className="text-sm text-slate-500">{description}</p>
          </div>
        </div>
        <StatusBadge variant="brand">{phase}</StatusBadge>
      </div>
    </div>
  );
}
