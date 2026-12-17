import { Link } from 'react-router-dom';

const TONES = {
  indigo: 'bg-indigo-50 text-indigo-600',
  emerald: 'bg-emerald-50 text-emerald-600',
  amber: 'bg-amber-50 text-amber-600',
  red: 'bg-red-50 text-red-600',
  slate: 'bg-slate-100 text-slate-600',
};

export default function KpiStatCard({
  title,
  value,
  subtitle = '',
  icon: Icon,
  tone = 'indigo',
  to = '',
  linkLabel = '',
}) {
  return (
    <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-slate-500">{title}</span>
          {Icon && (
            <span
              className={`inline-flex h-8 w-8 items-center justify-center rounded-lg ${
                TONES[tone] || TONES.indigo
              }`}
            >
              <Icon className="h-4 w-4" />
            </span>
          )}
        </div>
        <p className="mt-2 text-2xl font-semibold text-slate-900">{value}</p>
        {subtitle && (
          <p className="mt-1 text-xs text-slate-500">{subtitle}</p>
        )}
      </div>

      {to && (
        <div className="mt-4 pt-2 border-t border-slate-100">
          <Link
            to={to}
            className="text-xs font-semibold text-indigo-600 hover:text-indigo-700"
          >
            {linkLabel || 'View details →'}
          </Link>
        </div>
      )}
    </div>
  );
}
