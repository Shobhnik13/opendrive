import {useEffect, useRef, useState} from 'react';
import type {CSSProperties, PointerEvent, ReactNode} from 'react';

import {ArrowIcon, CheckIcon, ClaudeIcon, GitHubIcon, ReplayIcon, StarIcon} from '../components/icons';
import {Logo} from '../components/Logo';
import {OnboardAgentButton, REPOSITORY_URL} from '../components/OnboardAgentButton';
import {ThemeToggle} from '../components/ThemeToggle';
import '../landing.css';

const LOCAL_HOSTNAMES = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);

const POINTS = [
  {title: 'Private by default', body: 'Every upload starts private. Only you, logged in, can open it. Nothing is listed or indexed.'},
  {title: 'One short link', body: 'Flip a file to public and the link is copied: your domain, eight characters, no account wall.'},
  {title: 'Take it back', body: 'Switch it to private, or make a new link and the old one stops working. Delete removes the file for good.'},
];

const STEPS = [
  {label: '01 · Upload', title: 'Drop it anywhere', body: 'Drag files onto the page. Big videos upload in parallel pieces, so 4 GB feels like 4 MB.'},
  {label: '02 · Keep', title: 'Private until you say so', body: 'Your files sit behind your own account. A private file’s link shows “not found”, so nobody can even tell it exists.'},
  {label: '03 · Share', title: 'Flip one switch', body: 'Public gives a clean page: the PDF reader, a video player with seeking, images and audio, and a download button.'},
  {label: '04 · Watch', title: 'See who opened it', body: 'Views, unique visitors, downloads and where people came from, for every file. Plus how much of the free plan is left.'},
];

const FEATURES = [
  {name: 'PDF reader', detail: 'Opens in the browser. No download needed to read it.'},
  {name: 'Video streaming', detail: 'Skip to any point, even in long recordings. No waiting for the whole file.'},
  {name: 'Images and audio', detail: 'Shown inline, at full size, with the original file name.'},
  {name: 'Fresh links', detail: 'Make a new link when one travels too far. The old one stops working at once.'},
  {name: 'Per-file analytics', detail: 'Views, unique visitors, downloads, sources and devices for every link you share.'},
  {name: 'Any screen', detail: 'The viewer works on phones, tablets and desktops, in light or dark.'},
];

const AGENT_ABILITIES = ['Upload from your laptop or any link', 'Share, rename and make fresh links', 'Find files and see who opened them', 'Check how much space is left'];

const MCP_URL = `${REPOSITORY_URL}/tree/main/mcp`;

const PRICES = [
  {name: 'Storage', free: '10 GB', after: 'then about $0.015 per GB'},
  {name: 'Uploads', free: '1 million', after: 'then $4.50 per million'},
  {name: 'Views and downloads', free: '10 million', after: 'then $0.36 per million'},
  {name: 'Bandwidth', free: 'unlimited', after: 'always free'},
];

const DEMO_FILES = [
  {kind: 'pdf', name: 'resume-2026.pdf', size: '184 KB', state: 'flip'},
  {kind: 'video', name: 'goa-trip-final.mp4', size: '1.8 GB', state: 'private'},
  {kind: 'image', name: 'passport-scan.jpg', size: '2.1 MB', state: 'private'},
  {kind: 'pdf', name: 'thesis-draft.pdf', size: '6.4 MB', state: 'public'},
];

const DEMO_METERS = [
  {label: 'Storage', value: '2.4 GB', limit: '10 GB', percent: 24},
  {label: 'Uploads', value: '1.2K', limit: '1M', percent: 2},
  {label: 'Views', value: '38K', limit: '10M', percent: 3},
];

export function Landing() {
  let host = window.location.host;
  let isLocal = LOCAL_HOSTNAMES.has(window.location.hostname);

  useEffect(() => {
    document.title = 'Open Drive · private by default, shared by link';
  }, []);

  return (
    <div className="brand-surface landing">
      <header className="marketing-nav">
        <div className="marketing-container marketing-nav-inner">
          <Logo />
          <nav className="marketing-links" aria-label="Sections">
            <a href="#how-it-works">How it works</a>
            <a href="#usage">Pricing</a>
            <a href="#features">Features</a>
            <a href="#agents">Agents</a>
          </nav>
          <div className="marketing-nav-actions">
            <ThemeToggle />
            {isLocal ? (
              <>
                <GitHubStarLink />
                <MyFilesLink />
              </>
            ) : (
              <GitHubStarLink emphasis="primary" />
            )}
          </div>
        </div>
      </header>

      <main>
        <section className="hero">
          <div className="marketing-container hero-grid">
            <div className="hero-copy">
              <p className="eyebrow reveal">Your own file drive · self-hosted</p>
              <h1 className="hero-title reveal" style={{'--stagger': '80ms'} as CSSProperties}>
                Your files, on your own domain. <span className="marker">Private until you share them.</span>
              </h1>
              <p className="hero-subtitle reveal" style={{'--stagger': '160ms'} as CSSProperties}>
                Upload PDFs, videos and anything else. Keep them locked, or flip one switch and send a short link that opens a clean viewer. See who opened what. Or just ask your agent to do it.
              </p>
              <div className="hero-actions reveal" style={{'--stagger': '240ms'} as CSSProperties}>
                {isLocal ? <MyFilesLink large /> : <GitHubStarLink emphasis="primary" large />}
                {isLocal ? <GitHubStarLink large /> : null}
              </div>
              <div className="hero-agent reveal" style={{'--stagger': '300ms'} as CSSProperties}>
                <OnboardAgentButton />
              </div>
              <dl className="hero-facts reveal" style={{'--stagger': '320ms'} as CSSProperties}>
                <div>
                  <dt>Stored in</dt>
                  <dd>your own storage</dd>
                </div>
                <div>
                  <dt>Shared with</dt>
                  <dd>one 8-character link</dd>
                </div>
                <div>
                  <dt>Costs</dt>
                  <dd>$0 on the free plan</dd>
                </div>
              </dl>
            </div>
            <HeroDemo host={host} />
          </div>
        </section>

        <section className="marketing-section">
          <div className="marketing-container">
            <p className="eyebrow">Why build it</p>
            <h2 className="section-statement">
              Drive links are long, tied to an account and full of someone else’s logo. <em>This one is just mine.</em>
            </h2>
            <ScrollReveal className="problem-grid">
              {POINTS.map((point, index) => (
                <div key={point.title} className="problem-point">
                  <span className="problem-index">0{index + 1}</span>
                  <h3>{point.title}</h3>
                  <p>{point.body}</p>
                </div>
              ))}
            </ScrollReveal>
          </div>
        </section>

        <section className="marketing-section" id="how-it-works">
          <div className="marketing-container">
            <p className="eyebrow">How it works</p>
            <h2 className="section-title">
              From <em>“send me that file”</em> to a link, in four steps.
            </h2>
            <ScrollReveal>
              <ol className="workflow">
                {STEPS.map((step) => (
                  <li key={step.label} className="workflow-step">
                    <span className="workflow-label">{step.label}</span>
                    <h3>{step.title}</h3>
                    <p>{step.body}</p>
                  </li>
                ))}
              </ol>
            </ScrollReveal>
          </div>
        </section>

        <section className="marketing-section" id="usage">
          <div className="marketing-container split-grid">
            <div>
              <p className="eyebrow">The free plan</p>
              <h2 className="section-title">
                Know where the free plan ends. <em>Before the bill does.</em>
              </h2>
              <p className="section-body">
                Files live in your own Cloudflare storage, and most people never leave its free plan. Every upload and every view counts a little, and big videos count a few more. The drive keeps an eye on it each month and shows how close
                you are.
              </p>
              <p className="footnote">Prices from Cloudflare, per month. Check their pricing page for current numbers.</p>
            </div>
            <ScrollReveal>
              <div className="price-card">
                <div className="price-head">
                  <span>Per month</span>
                  <span>free · then</span>
                </div>
                {PRICES.map((price) => (
                  <div key={price.name} className="price-row">
                    <span className="price-name">{price.name}</span>
                    <span className="price-free">{price.free}</span>
                    <span className="price-after">{price.after}</span>
                  </div>
                ))}
              </div>
            </ScrollReveal>
          </div>
        </section>

        <section className="marketing-section" id="features">
          <div className="marketing-container">
            <p className="eyebrow">What a link opens</p>
            <h2 className="section-title">
              A viewer, not a download prompt. <em>Unless you want one.</em>
            </h2>
            <ScrollReveal>
              <SpotlightGrid>
                {FEATURES.map((feature) => (
                  <div key={feature.name} className="feature">
                    <h3>{feature.name}</h3>
                    <p>{feature.detail}</p>
                  </div>
                ))}
              </SpotlightGrid>
            </ScrollReveal>
          </div>
        </section>

        <section className="marketing-section" id="agents">
          <div className="marketing-container split-grid">
            <div>
              <p className="eyebrow">Works with your agent</p>
              <h2 className="section-title">
                Tell your agent. <em>It runs the drive for you.</em>
              </h2>
              <p className="section-body">Connect Claude Code, Codex, Cursor or OpenCode in about a minute. Your agent can upload, share and tidy your files, and tell you who opened them. Before anything risky, it asks you first.</p>
              <ul className="agent-abilities">
                {AGENT_ABILITIES.map((ability) => (
                  <li key={ability}>
                    <CheckIcon size={14} />
                    {ability}
                  </li>
                ))}
              </ul>
              <div className="agent-cta">
                <OnboardAgentButton />
                <a className="text-link" href={MCP_URL} target="_blank" rel="noreferrer">
                  Open-source MCP server <ArrowIcon size={13} />
                </a>
              </div>
            </div>
            <ScrollReveal>
              <AgentChat host={host} />
            </ScrollReveal>
          </div>
        </section>

        <section className="final-cta">
          <div className="marketing-container final-cta-inner">
            <h2>
              Drop a file. <em>Send a link.</em>
            </h2>
            <p>Everything stays private until you flip the switch.</p>
            <div className="final-cta-actions">
              {isLocal ? <MyFilesLink large /> : null}
              <GitHubStarLink emphasis={isLocal ? 'secondary' : 'primary'} large />
            </div>
            <OnboardAgentButton />
          </div>
        </section>
      </main>

      <footer className="marketing-footer">
        <div className="marketing-container marketing-footer-inner">
          <Logo />
          <span className="footer-links">
            <span>Self-hosted · MIT licensed</span>
            <a href={REPOSITORY_URL} target="_blank" rel="noreferrer" className="footer-link">
              GitHub
            </a>
          </span>
        </div>
      </footer>
    </div>
  );
}

function HeroDemo({host}: {host: string}) {
  let [run, setRun] = useState(0);

  return (
    <div className="hero-visual">
      <button type="button" className="replay-button" onClick={() => setRun((value) => value + 1)}>
        <ReplayIcon /> replay
      </button>
      <div key={run} className="demo">
        <div className="demo-window">
          <div className="demo-bar">
            <span className="demo-dot" />
            <span className="demo-dot" />
            <span className="demo-dot" />
            <span className="demo-url">{host}/app</span>
          </div>
          <ul className="demo-files">
            {DEMO_FILES.map((file, index) => (
              <li key={file.name} className="demo-file" style={{'--row-delay': `${250 + index * 140}ms`} as CSSProperties}>
                <span className={`demo-kind kind-${file.kind}`}>{file.kind}</span>
                <span className="demo-name">
                  {file.name}
                  <small>{file.size}</small>
                </span>
                <span className={`demo-switch demo-switch-${file.state}`}>
                  <i />
                </span>
                <span className={`demo-state demo-state-${file.state}`}>
                  <span>private</span>
                  <span>public</span>
                </span>
              </li>
            ))}
          </ul>
          <div className="demo-toast">
            Link copied · <strong>{host}/k3x9QaBc</strong>
          </div>
        </div>
        <div className="demo-usage">
          <div className="demo-usage-head">
            <span>This month</span>
            <span className="demo-ok">within free tier</span>
          </div>
          {DEMO_METERS.map((meter, index) => (
            <div key={meter.label} className="demo-meter" style={{'--meter-delay': `${2600 + index * 120}ms`} as CSSProperties}>
              <span className="demo-meter-label">{meter.label}</span>
              <span className="demo-track">
                <span className="demo-fill" style={{width: `${meter.percent}%`}} />
              </span>
              <span className="demo-meter-value">
                {meter.value} <span>/ {meter.limit}</span>
              </span>
            </div>
          ))}
          <p className="demo-caption">Example data</p>
        </div>
      </div>
    </div>
  );
}

function AgentChat({host}: {host: string}) {
  let lines: {who: 'you' | 'agent' | 'ask'; text: string; link?: string}[] = [
    {who: 'you', text: 'Upload ~/Downloads/resume.pdf and share it'},
    {who: 'agent', text: 'Uploaded resume.pdf (89 KB) and made it public.', link: `${host}/k3x9QaBc`},
    {who: 'you', text: 'Delete old-resume.pdf'},
    {who: 'ask', text: 'Delete “old-resume.pdf” for good? This cannot be undone.'},
    {who: 'you', text: 'Yes'},
    {who: 'agent', text: 'Deleted old-resume.pdf.'},
    {who: 'you', text: 'Which file got the most views this week?'},
    {who: 'agent', text: 'thesis-draft.pdf: 38 views from 21 people, mostly from LinkedIn.'},
  ];

  return (
    <div className="chat-card">
      <div className="chat-head">
        <span className="chat-title">
          <ClaudeIcon size={15} /> Claude Code
        </span>
        <span className="chat-status">
          <span className="chat-dot" /> open-drive connected
        </span>
      </div>
      <ol className="chat-lines">
        {lines.map((line, index) => (
          <li key={index} className={`chat-line chat-line-${line.who}`} style={{'--line-index': index} as CSSProperties}>
            {line.who === 'ask' ? (
              <div className="chat-ask">
                <span>{line.text}</span>
                <span className="chat-ask-actions">
                  <span className="chat-yes">Yes</span>
                  <span className="chat-no">No</span>
                </span>
              </div>
            ) : (
              <span className="chat-bubble">
                {line.text}
                {line.link ? <span className="chat-link">{line.link}</span> : null}
              </span>
            )}
          </li>
        ))}
      </ol>
      <p className="demo-caption">Example conversation</p>
    </div>
  );
}

function MyFilesLink({large = false}: {large?: boolean}) {
  return (
    <a href="/app" className={`button button-primary ${large ? 'button-large' : ''}`}>
      My files <ArrowIcon />
    </a>
  );
}

function GitHubStarLink({emphasis = 'secondary', large = false}: {emphasis?: 'primary' | 'secondary'; large?: boolean}) {
  return (
    <a href={REPOSITORY_URL} target="_blank" rel="noreferrer" className={`button button-${emphasis} github-star ${large ? 'button-large' : ''}`} aria-label="Star Open Drive on GitHub">
      <GitHubIcon />
      <span>Star on GitHub</span>
      <span className="github-star-icon">
        <StarIcon />
      </span>
    </a>
  );
}

function ScrollReveal({children, className}: {children: ReactNode; className?: string}) {
  let target = useRef<HTMLDivElement>(null);
  let [visible, setVisible] = useState(false);

  useEffect(() => {
    let element = target.current;

    if (!element) {
      return;
    }

    let observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      {threshold: 0.18},
    );

    observer.observe(element);

    return () => observer.disconnect();
  }, []);

  return (
    <div ref={target} className={className} data-reveal="" data-visible={visible ? '' : undefined}>
      {children}
    </div>
  );
}

function SpotlightGrid({children}: {children: ReactNode}) {
  let moveSpotlight = (event: PointerEvent<HTMLDivElement>) => {
    let item = (event.target as HTMLElement).closest<HTMLElement>('.feature');

    if (!item) {
      return;
    }

    let bounds = item.getBoundingClientRect();
    item.style.setProperty('--spot-x', `${event.clientX - bounds.left}px`);
    item.style.setProperty('--spot-y', `${event.clientY - bounds.top}px`);
  };

  return (
    <div className="feature-grid" onPointerMove={moveSpotlight}>
      {children}
    </div>
  );
}
