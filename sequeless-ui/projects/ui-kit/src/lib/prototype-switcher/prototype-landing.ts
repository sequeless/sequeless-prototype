/**
 * PROTOTYPE, throwaway. The layout the three landing pages share (/objects, /ontology, /automation): cards
 * that are full width on a phone and a grid on wide screens. The look of the parts (header, card, badge,
 * stats, buttons) is the shared component set; a component adds this string to its `styles` for the layout
 * and only writes what is its own.
 */
export const PROTO_LANDING_STYLES = `
  /* Phone first; the wide layout is added at 901px. One spacing scale: 4 / 8 / 12 / 16 / 24. */
  :host { display: block; padding-bottom: 48px; }
  .sq-h2 + .sq-hint { margin-bottom: 12px; max-width: 70ch; }
  .grid { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; }
  .card { display: flex; flex-direction: column; gap: 12px; }
  .chead { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; }
  .chead .sq-h3 { margin: 0; }
  .chead .sq-h3 a { color: inherit; text-decoration: none; }
  .chead .sq-h3 a:hover { color: var(--sq-brand-700); }
  .line { margin: 0; font-size: var(--sq-text-sm); line-height: 1.5; color: var(--sq-ink-700); }
  .line.dim, .dim { color: var(--sq-ink-500); }
  .tags { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; margin: 0; padding: 0; list-style: none; font-size: var(--sq-text-xs); color: var(--sq-ink-500); }
  .sq-actions { margin-top: auto; }
  .sq-actions .primary { flex: 1 1 auto; }
  /* A way in with a few words on when to use it: a row to tap, not a bare link. */
  .ways { display: grid; margin: 0 -8px -8px; padding: 0; list-style: none; }
  .ways a { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 0 8px; padding: 8px; border-top: 1px solid var(--sq-line); color: inherit; text-decoration: none; border-radius: var(--sq-radius-sm); }
  .ways a:hover { background: var(--sq-brand-50); }
  .ways strong { font-size: var(--sq-text-sm); font-weight: 600; color: var(--sq-brand-700); }
  .ways span { grid-column: 1; font-size: var(--sq-text-sm); line-height: 1.4; color: var(--sq-ink-500); }
  .ways i { grid-column: 2; grid-row: 1 / span 2; font-style: normal; font-size: 18px; color: var(--sq-ink-300); }
  @media (min-width: 901px) {
    .grid { grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); gap: 16px; }
  }
`;
