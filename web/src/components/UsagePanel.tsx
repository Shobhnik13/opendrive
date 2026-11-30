import type { Usage } from '../lib/api';
import { formatBytes, formatNumber } from '../lib/format';

export function UsagePanel({
  usage,
  onRefresh,
  refreshing,
}: {
  usage: Usage | null;
  onRefresh: () => void;
  refreshing: boolean;
}) {
  if (!usage) {
    return (
      <section className="panel usage">
        <div className="panel-head">
          <span>This month</span>
          <span>loading…</span>
        </div>
      </section>
    );
  }

  const month = new Date(usage.period.start).toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
  const over = usage.estimated_cost_usd > 0;

  return (
    <section className="panel usage">
      <div className="panel-head">
        <span>{month}</span>
        <span className={over ? 'bad' : 'good'}>
          {over ? `est. bill $${usage.estimated_cost_usd.toFixed(2)}` : 'within free tier'}
        </span>
      </div>

      <div className="meters">
        <Meter
          label="Storage"
          value={usage.storage.bytes}
          limit={usage.limits.storage_bytes}
          format={formatBytes}
          hint={`${formatNumber(usage.files.count)} files`}
        />
        <Meter
          label="Uploads"
          value={usage.operations?.class_a ?? null}
          limit={usage.limits.class_a_ops}
          format={formatNumber}
          hint="free each month"
        />
        <Meter
          label="Views"
          value={usage.operations?.class_b ?? null}
          limit={usage.limits.class_b_ops}
          format={formatNumber}
          hint="opens and downloads, free each month"
        />
      </div>

      <div className="usage-foot">
        <div className="types">
          {usage.files.by_type.length ? (
            usage.files.by_type.map((row) => (
              <span key={row.category} className="type-chip">
                <span className={`dot kind-${row.category}`} />
                {row.category} · {row.count} · {formatBytes(row.bytes)}
              </span>
            ))
          ) : (
            <span className="faint">No files yet</span>
          )}
        </div>
        <span className="usage-source">
          updated{' '}
          {new Date(usage.updated_at).toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          })}
          <button type="button" className="text-button" onClick={onRefresh} disabled={refreshing}>
            {refreshing ? 'refreshing…' : 'refresh'}
          </button>
        </span>
      </div>
    </section>
  );
}

function Meter({
  label,
  value,
  limit,
  format,
  hint,
}: {
  label: string;
  value: number | null;
  limit: number;
  format: (n: number) => string;
  hint: string;
}) {
  const percent = value === null ? 0 : Math.min(100, (value / limit) * 100);
  const level = percent >= 90 ? 'danger' : percent >= 70 ? 'warn' : 'ok';

  return (
    <div className="meter">
      <div className="meter-head">
        <span className="meter-label">{label}</span>
        <span className="mono faint">
          {value === null ? '—' : `${percent.toFixed(percent > 0 && percent < 1 ? 2 : 0)}%`}
        </span>
      </div>
      <div className="meter-value">
        {value === null ? 'n/a' : format(value)}
        <span> / {format(limit)}</span>
      </div>
      <div className="track">
        <div className={`fill ${level}`} style={{ width: `${percent}%` }} />
      </div>
      <span className="mono faint">{hint}</span>
    </div>
  );
}
