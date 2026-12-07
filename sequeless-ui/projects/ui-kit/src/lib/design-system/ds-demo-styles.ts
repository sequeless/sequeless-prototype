/**
 * The layout every section of the design-system page shares: one `article.demo` per component, with its
 * name, its selector or class, one sentence on when to use it, and the live stage. Component styles are scoped
 * to their own template, so each section includes this string in its own `styles`.
 */
export const DS_DEMO_STYLES = `
  :host { display: block; }
  .ds-section { margin-bottom: var(--sq-space-8); }
  .lede { margin: 0 0 var(--sq-space-3); color: var(--sq-ink-700); max-width: 720px; }
  .lede code, .demo > header code, .also code, .rules code {
    display: inline-block; margin-right: 4px; padding: 1px 4px; border-radius: 4px;
    background: var(--sq-paper-200); color: var(--sq-ink-700); font-size: var(--sq-text-xs);
  }
  .demo { margin: 0 0 var(--sq-space-6); padding-top: var(--sq-space-4); border-top: 1px solid var(--sq-line); }
  .demo > header h3 { display: inline-block; margin: 0 var(--sq-space-2) var(--sq-space-1) 0; }
  .demo > header p, .also {
    margin: var(--sq-space-1) 0 var(--sq-space-3); max-width: 720px;
    font-size: var(--sq-text-sm); line-height: 1.5; color: var(--sq-ink-700);
  }
  .also { margin-top: var(--sq-space-2); }
  .stage {
    display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--sq-space-3); padding: var(--sq-space-4);
    border: 1px dashed var(--sq-line); border-radius: var(--sq-radius-md); background: var(--sq-paper-50);
  }
  .stage > * { margin: 0; min-width: 0; }
  .stage.tall { min-height: 176px; align-content: start; }
  .stage .sq-check + .sq-check { margin-top: var(--sq-space-2); }
  .stage .sq-btn + .sq-btn { margin-left: var(--sq-space-2); }
  @media (min-width: 901px) {
    .stage.grid { grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: start; }
  }
`;
