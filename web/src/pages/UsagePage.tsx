import type { Usage } from '../lib/api';
import { UsagePanel } from '../components/UsagePanel';

export function UsagePage({
  usage,
  refreshing,
  onRefresh,
}: {
  usage: Usage | null;
  refreshing: boolean;
  onRefresh: () => void;
}) {
  return (
    <section className="view">
      <div className="view-heading">
        <div>
          <p className="eyebrow">Free plan · this month</p>
          <h1 className="app-title">
            Usage. <em>Know where the free plan ends.</em>
          </h1>
        </div>
      </div>

      <UsagePanel usage={usage} refreshing={refreshing} onRefresh={onRefresh} />

      <section className="panel">
        <div className="panel-head">
          <span>What counts</span>
          <span>free each month</span>
        </div>
        <ul className="actions-list">
          <li>
            <span>Storing files</span>
            <span className="mono">10 GB</span>
          </li>
          <li>
            <span>Uploading a file</span>
            <span className="mono">1 upload · big videos count a few more</span>
          </li>
          <li>
            <span>Opening or downloading a file</span>
            <span className="mono">1 view · skipping through a video counts a few more</span>
          </li>
          <li>
            <span>Deleting a file</span>
            <span className="mono">free</span>
          </li>
          <li>
            <span>Bandwidth</span>
            <span className="mono">always free</span>
          </li>
        </ul>
      </section>
    </section>
  );
}
