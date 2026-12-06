/**
 * PROTOTYPE, throwaway. The one look the three landing pages share (/objects, /ontology, /automation with
 * `?variant=A`): a title with a sentence of purpose, then cards that are full width on a phone and a grid on
 * wide screens. A component adds this string to its `styles` and only writes what is its own.
 */
export const PROTO_LANDING_STYLES = `
  /* Phone first; the wide layout is added at 901px. One spacing scale: 4 / 8 / 12 / 16 / 24. */
  :host { display: block; padding-bottom: 88px; }
  .lead h2 { margin: 0 0 4px; font-family: var(--sq-font-brand); font-size: var(--sq-text-xl); line-height: 1.2; }
  .lead p { margin: 0 0 16px; max-width: 70ch; font-size: var(--sq-text-md); line-height: 1.5; color: var(--sq-ink-700); }
  .sub { margin: 24px 0 4px; font-size: var(--sq-text-lg); font-weight: 600; }
  .subnote { margin: 0 0 12px; max-width: 70ch; font-size: var(--sq-text-sm); line-height: 1.5; color: var(--sq-ink-500); }
  .grid { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; }
  .card { display: flex; flex-direction: column; gap: 12px; min-width: 0; padding: 16px; border: 1px solid var(--sq-line); border-radius: var(--sq-radius-md); background: var(--sq-paper-0); }
  .card.quiet { background: none; border-style: dashed; }
  .chead { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 8px; }
  .chead h3 { margin: 0; font-family: var(--sq-font-brand); font-size: var(--sq-text-lg); font-weight: 600; line-height: 1.3; }
  .chead h3 a { color: inherit; text-decoration: none; }
  .chead h3 a:hover { color: var(--sq-brand-700); }
  .api { font-family: var(--sq-font-mono); font-size: 12px; color: var(--sq-ink-500); }
  .badge { display: inline-block; padding: 0 8px; border-radius: var(--sq-radius-pill); background: var(--sq-paper-200); color: var(--sq-ink-700); font-size: var(--sq-text-xs); font-weight: 600; line-height: 20px; white-space: nowrap; }
  .badge.accent { background: var(--sq-accent-100); color: var(--sq-accent-700); }
  .badge.warn { background: var(--sq-warning-container); color: var(--sq-warning); }
  .line { margin: 0; font-size: var(--sq-text-sm); line-height: 1.5; color: var(--sq-ink-700); }
  .line.dim { color: var(--sq-ink-500); }
  .stats { display: flex; flex-wrap: wrap; gap: 8px 24px; margin: 0; }
  .stats div { min-width: 0; }
  .stats dt { font-size: var(--sq-text-xs); color: var(--sq-ink-500); line-height: 1.4; }
  .stats dd { margin: 0; font-size: var(--sq-text-lg); font-weight: 600; line-height: 1.3; color: var(--sq-ink-900); font-variant-numeric: tabular-nums; }
  .stats dd small { font-size: 12px; font-weight: 400; color: var(--sq-ink-500); }
  .pills { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; margin: 0; padding: 0; list-style: none; font-size: 12px; color: var(--sq-ink-700); }
  .pill { display: inline-flex; align-items: center; gap: 4px; padding: 0 8px; border: 1px solid var(--sq-line); border-radius: var(--sq-radius-pill); line-height: 22px; white-space: nowrap; }
  .pill b { font-weight: 600; color: var(--sq-ink-900); }
  .acts { display: flex; flex-wrap: wrap; gap: 8px; margin-top: auto; }
  .act { display: inline-flex; align-items: center; justify-content: center; min-height: 40px; padding: 0 16px; box-sizing: border-box; border: 1px solid var(--sq-ink-300); border-radius: var(--sq-radius-pill); background: var(--sq-paper-0); color: var(--sq-ink-900) !important; font-size: var(--sq-text-sm); font-weight: 600; text-decoration: none; white-space: nowrap; }
  .act:hover { border-color: var(--sq-brand-600); }
  .act.primary { flex: 1 1 auto; border-color: var(--mat-sys-primary); background: var(--mat-sys-primary); color: var(--mat-sys-on-primary) !important; }
  /* A way in with a few words on when to use it: a row to tap, not a bare link. */
  .ways { display: grid; margin: 0 -8px -8px; padding: 0; list-style: none; }
  .ways a { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 0 8px; padding: 8px; border-top: 1px solid var(--sq-line); color: inherit; text-decoration: none; border-radius: var(--sq-radius-sm); }
  .ways a:hover { background: var(--sq-brand-50); }
  .ways strong { font-size: var(--sq-text-sm); font-weight: 600; color: var(--sq-brand-700); }
  .ways span { grid-column: 1; font-size: 12px; line-height: 1.4; color: var(--sq-ink-500); }
  .ways i { grid-column: 2; grid-row: 1 / span 2; font-style: normal; font-size: 18px; color: var(--sq-ink-300); }
  .wait { color: var(--sq-ink-500); }
  @media (min-width: 901px) {
    .lead h2 { font-size: var(--sq-text-2xl); }
    .grid { grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); gap: 16px; }
  }
`;
