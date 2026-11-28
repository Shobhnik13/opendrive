import {useEffect, useState} from 'react';

import {api, shareUrl} from '../api';
import {formatBytes, formatNumber, kindOf} from '../format';

type Count = {value: string | null; count: number};

type Analytics = {
  file: {id: number; name: string; mime_type: string; size_bytes: number; visibility: 'private' | 'public'; share_id: string; view_count: number; created_at: string};
  period: {days: number; start: string; end: string};
  totals: {views: number; downloads: number; unique_visitors: number; last_event_at: string | null};
  daily: {date: string; views: number; downloads: number; unique_visitors: number}[];
  sources: Count[];
  devices: Count[];
  browsers: Count[];
  systems: Count[];
  countries: Count[];
  recent: {id: number; event: 'view' | 'download'; source: string; device: string; browser: string; os: string; country: string | null; created_at: string}[];
};

const RANGES = [7, 30, 90];

const countryNames = new Intl.DisplayNames(undefined, {type: 'region'});

export function FileAnalytics({fileId, onBack}: {fileId: number; onBack: () => void}) {
  let [days, setDays] = useState(30);
  let [data, setData] = useState<Analytics | null>(null);
  let [error, setError] = useState('');

  useEffect(() => {
    setError('');
    api<{analytics: Analytics}>('GET', `/files/${fileId}/analytics?days=${days}`)
      .then((result) => setData(result.analytics))
      .catch((err) => setError(err.message));
  }, [fileId, days]);

  if (error) {
    return (
      <section className="view">
        <button type="button" className="back-link" onClick={onBack}>
          ← Uploads
        </button>
        <p className="error">{error}</p>
      </section>
    );
  }

  if (!data) {
    return (
      <section className="view">
        <p className="faint">Loading analytics…</p>
      </section>
    );
  }

  let kind = kindOf(data.file.mime_type);

  return (
    <section className="view">
      <button type="button" className="back-link" onClick={onBack}>
        ← Uploads
      </button>

      <div className="view-heading">
        <div className="min-0">
          <p className="eyebrow">
            <span className={`kind-text kind-${kind}`}>{kind}</span> · {formatBytes(data.file.size_bytes)} · {data.file.visibility}
          </p>
          <h1 className="app-title truncate" title={data.file.name}>
            {data.file.name}
          </h1>
        </div>
        <div className="filters" role="tablist" aria-label="Time range">
          {RANGES.map((range) => (
            <button key={range} type="button" role="tab" aria-selected={days === range} className={days === range ? 'filter active' : 'filter'} onClick={() => setDays(range)}>
              {range} days
            </button>
          ))}
        </div>
      </div>

      {data.file.visibility === 'private' ? <p className="callout">This file is private, so nobody else can open it right now. Make it public to start counting views.</p> : null}

      <div className="stat-grid">
        <Stat label="Views" value={formatNumber(data.totals.views)} hint={`last ${days} days`} />
        <Stat label="Unique visitors" value={formatNumber(data.totals.unique_visitors)} hint="people, not page loads" />
        <Stat label="Downloads" value={formatNumber(data.totals.downloads)} hint="from the download button" />
        <Stat label="Last opened" value={data.totals.last_event_at ? timeAgo(data.totals.last_event_at) : '—'} hint={`${formatNumber(data.file.view_count)} views all time`} />
      </div>

      <DailyChart daily={data.daily} />

      <div className="breakdown-grid">
        <Breakdown title="Where they came from" rows={data.sources} total={data.totals.views + data.totals.downloads} empty="No visits yet" />
        <Breakdown title="Devices" rows={data.devices} total={data.totals.views + data.totals.downloads} empty="No visits yet" />
        <Breakdown title="Browsers" rows={data.browsers} total={data.totals.views + data.totals.downloads} empty="No visits yet" />
        <Breakdown title="Operating systems" rows={data.systems} total={data.totals.views + data.totals.downloads} empty="No visits yet" />
        <Breakdown
          title="Countries"
          rows={data.countries.map((row) => ({value: row.value ? `${flag(row.value)} ${countryNames.of(row.value) || row.value}` : 'Unknown', count: row.count}))}
          total={data.countries.reduce((sum, row) => sum + row.count, 0)}
          empty="Countries show up once the drive runs on your own domain"
        />
      </div>

      <section className="panel">
        <div className="panel-head">
          <span>Recent activity</span>
          <span>{data.recent.length ? `last ${data.recent.length}` : ''}</span>
        </div>
        {data.recent.length ? (
          <ul className="activity">
            {data.recent.map((row) => (
              <li key={row.id}>
                <span className={row.event === 'download' ? 'activity-event download' : 'activity-event'}>{row.event === 'download' ? 'Downloaded' : 'Opened'}</span>
                <span>
                  from <strong>{row.source}</strong>
                </span>
                <span className="faint">
                  {row.device} · {row.browser} · {row.os}
                  {row.country ? ` · ${flag(row.country)} ${row.country}` : ''}
                </span>
                <span className="mono faint">{timeAgo(row.created_at)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="note padded">{data.file.visibility === 'public' ? `Nobody has opened it yet. Share ${shareUrl(data.file.share_id).replace(/^https?:\/\//, '')} to start.` : 'Nothing yet.'}</p>
        )}
      </section>
    </section>
  );
}

function Stat({label, value, hint}: {label: string; value: string; hint: string}) {
  return (
    <div className="stat">
      <span className="stat-label">{label}</span>
      <span className="stat-value">{value}</span>
      <span className="mono faint">{hint}</span>
    </div>
  );
}

function DailyChart({daily}: {daily: Analytics['daily']}) {
  let [hover, setHover] = useState<number | null>(null);
  let max = Math.max(...daily.map((day) => day.views), 0);
  let top = max <= 4 ? 4 : Math.ceil(max / 4) * 4;
  let total = daily.reduce((sum, day) => sum + day.views, 0);
  let active = hover !== null ? daily[hover] : null;
  let labelEvery = Math.ceil(daily.length / 6);

  return (
    <section className="panel chart-panel">
      <div className="panel-head">
        <span>Views per day</span>
        <span>{active ? `${shortDate(active.date)} · ${active.views} views · ${active.unique_visitors} people · ${active.downloads} downloads` : `${formatNumber(total)} views`}</span>
      </div>
      <div className="chart" role="img" aria-label={`Views per day, ${total} in total`}>
        <div className="chart-grid" aria-hidden="true">
          {[top, top / 2, 0].map((value) => (
            <div key={value} className="chart-gridline">
              <span>{value}</span>
            </div>
          ))}
        </div>
        <div className="chart-bars" onMouseLeave={() => setHover(null)}>
          {daily.map((day, index) => (
            <button
              key={day.date}
              type="button"
              className={hover === index ? 'chart-col hovered' : 'chart-col'}
              onMouseEnter={() => setHover(index)}
              onFocus={() => setHover(index)}
              onBlur={() => setHover(null)}
              aria-label={`${shortDate(day.date)}: ${day.views} views, ${day.unique_visitors} people, ${day.downloads} downloads`}
            >
              <span className="chart-bar" style={{height: `${(day.views / top) * 100}%`}} />
            </button>
          ))}
        </div>
        {total === 0 ? <div className="chart-empty">No views in this period</div> : null}
      </div>
      <div className="chart-axis" aria-hidden="true">
        {daily.map((day, index) => (
          <span key={day.date}>{index % labelEvery === 0 || index === daily.length - 1 ? shortDate(day.date) : ''}</span>
        ))}
      </div>
    </section>
  );
}

function Breakdown({title, rows, total, empty}: {title: string; rows: Count[]; total: number; empty: string}) {
  return (
    <section className="panel">
      <div className="panel-head">
        <span>{title}</span>
        <span>{rows.length ? `${rows.length}` : ''}</span>
      </div>
      {rows.length ? (
        <ul className="bars">
          {rows.map((row) => {
            let percent = total ? (row.count / total) * 100 : 0;

            return (
              <li key={row.value || 'unknown'} title={`${row.value}: ${row.count}`}>
                <span className="bars-label truncate">{row.value || 'Unknown'}</span>
                <span className="bars-track">
                  <span className="bars-fill" style={{width: `${percent}%`}} />
                </span>
                <span className="bars-value mono">
                  {formatNumber(row.count)} <span className="faint">{Math.round(percent)}%</span>
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="note padded">{empty}</p>
      )}
    </section>
  );
}

function shortDate(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString(undefined, {day: 'numeric', month: 'short', timeZone: 'UTC'});
}

function timeAgo(iso: string): string {
  let seconds = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  let steps: [number, string][] = [
    [60, 'second'],
    [60, 'minute'],
    [24, 'hour'],
    [30, 'day'],
    [12, 'month'],
  ];
  let value = seconds;

  for (let [size, unit] of steps) {
    if (value < size) {
      let rounded = Math.floor(value);

      return unit === 'second' ? 'just now' : `${rounded} ${unit}${rounded === 1 ? '' : 's'} ago`;
    }

    value /= size;
  }

  return `${Math.floor(value)} years ago`;
}

function flag(code: string): string {
  return /^[A-Z]{2}$/.test(code) ? String.fromCodePoint(...[...code].map((char) => 0x1f1e6 + char.charCodeAt(0) - 65)) : '';
}
