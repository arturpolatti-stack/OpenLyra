const COLORS = [
  'bg-app',
  'bg-surface',
  'bg-sunken',
  'ev',
  'hair',
  'strong',
  'tx',
  'tx2',
  'tx3',
  'fill',
  'link',
  'risk',
  'risk-t',
  'safe',
  'safe-t',
  'note',
]
const MOTION = [
  ['d-fast · d-base · d-slow · d-hero', '120 · 240 · 420 · 720ms'],
  ['e-out', 'cubic-bezier(.2, .8, .2, 1)'],
  ['e-emph', 'cubic-bezier(.05, .7, .1, 1)'],
  ['e-inout', 'cubic-bezier(.65, 0, .35, 1)'],
  ['e-spring', 'linear() spring, overshoot 1.1'],
  ['--ms', 'scales every duration · .001 under reduced motion'],
]

/** The values Paper and Night swap, the two typefaces and the motion scale. */
export function Tokens() {
  return (
    <section id="tokens" className="pg-tokens" aria-labelledby="tokens-title">
      <h2 id="tokens-title" className="pg-h2">
        Tokens
      </h2>
      <p className="ly-callout pg-lede">
        Paper is the reference mode and Night the dark one. Only these values change between them.
      </p>
      <div className="pg-swatches" role="list">
        {COLORS.map(c => (
          <div key={c} className="pg-swatch" role="listitem">
            <span style={{ background: `var(--${c})` }} />
            <code>{c}</code>
          </div>
        ))}
      </div>
      <div className="pg-type">
        <p className="ly-title">Newsreader is Lyra’s voice.</p>
        <p className="ly-note">Margin notes, in italic, say what a gap means.</p>
        <p className="ly-callout">Schibsted Grotesk is the interface: body, rows, buttons and labels.</p>
        <p className="ly-fine">12 · 13 · 15 · 16 · 17 px, with 24 and 32 for Newsreader.</p>
      </div>
      <dl className="ly-card pg-facts pg-motion">
        {MOTION.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
