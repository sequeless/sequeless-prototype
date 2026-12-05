/**
 * PROTOTYPE, throwaway. Variant A, "Command bar": one keyboard-first query line. Everything (free text,
 * filters, sort) is typed as tokens, with suggestions for properties, operators and known values.
 */
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { isRelationshipProperty } from '@sequeless/core-api';
import type { BrowseQueryState, FilterClause, FilterOperator, SortKey } from '@sequeless/core-api';

import { phrase, ProtoBrowseStore } from './proto-browse.store';

const OPS: readonly [string, FilterOperator][] = [
  ['!=', 'ne'],
  ['>=', 'gte'],
  ['<=', 'lte'],
  ['>', 'gt'],
  ['<', 'lt'],
  ['~', 'contains'],
  ['^', 'startswith'],
  [':', 'eq'],
];
const TOKEN = /"[^"]*"|\S+"[^"]*"|\S+/g;

interface Suggestion {
  text: string;
  hint: string;
  /** Replaces the token being typed; a trailing space commits it. */
  insert: string;
}

@Component({
  selector: 'sq-proto-browse-a',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  template: `
    <div class="bar">
      <span class="prompt">{{ store.typeName() }} ›</span>
      <input
        #box
        autofocus
        spellcheck="false"
        placeholder="Type to search. Try  status:open,blocked  priority>=3  assignedTo:none  sort:-dueDate"
        [value]="text()"
        (input)="typed(box.value)"
        (keydown)="key($event, box)"
        (focus)="open.set(true)"
        (blur)="open.set(false)"
      />
      <span class="count">{{ store.total() }} found</span>
    </div>
    @if (open() && suggestions().length) {
      <ul class="suggest">
        @for (s of suggestions(); track s.insert; let i = $index) {
          <li [class.active]="i === active()" (mousedown)="$event.preventDefault(); pick(s, box)">
            <code>{{ s.text }}</code> <span>{{ s.hint }}</span>
          </li>
        }
      </ul>
    }
    <p class="cheat">
      <code>word</code> free text · <code>prop:value</code> is · <code>prop:a,b</code> any of · <code>prop!=v</code> ·
      <code>prop>=n</code> · <code>prop~text</code> contains · <code>prop:none</code> empty · <code>sort:-prop</code> ·
      <kbd>Tab</kbd> accepts a suggestion
    </p>
    <div class="chips">
      @if (store.state().q; as q) {
        <span class="chip">text “{{ q }}”</span>
      }
      @for (c of store.state().filters; track $index) {
        <span class="chip" [class.bad]="isBad(c)">{{ say(c) }}</span>
      }
      @for (s of store.state().sort; track s.property) {
        <span class="chip sort">{{ s.direction === 'desc' ? '↓' : '↑' }} {{ s.property }}</span>
      }
    </div>
    @if (store.error(); as e) {
      <p class="error" role="alert">
        {{ e.title }}:
        @for (v of e.violations; track $index) {
          {{ v.property }} — {{ v.message }}.
        } @empty {
          {{ e.detail }}
        }
      </p>
    }
    <table>
      <thead>
        <tr>
          @for (c of store.columns(); track c.name) {
            <th>{{ c.label }}</th>
          }
        </tr>
      </thead>
      <tbody>
        @for (row of store.rows(); track row.id) {
          <tr [routerLink]="['/objects', store.typeName(), row.id]">
            @for (c of store.columns(); track c.name) {
              <td>{{ store.cell(row, c) }}</td>
            }
          </tr>
        } @empty {
          <tr><td [attr.colspan]="store.columns().length" class="empty">Nothing matches. Remove a token to widen the search.</td></tr>
        }
      </tbody>
    </table>
    @if (store.total() > store.rows().length) {
      <button type="button" class="more" (click)="store.update({ size: 200 })">Show up to 200</button>
    }
  `,
  styles: `
    :host { display: block; font-family: var(--mat-sys-body-medium-font, sans-serif); }
    .bar { display: flex; align-items: center; gap: 8px; border: 2px solid var(--mat-sys-primary); border-radius: 10px; padding: 6px 12px; background: var(--mat-sys-surface-container-lowest); }
    .prompt { font-weight: 600; color: var(--mat-sys-primary); white-space: nowrap; }
    input { flex: 1; border: 0; outline: 0; font: 15px var(--sq-font-mono); background: transparent; padding: 8px 0; }
    .count { color: var(--mat-sys-on-surface-variant); white-space: nowrap; }
    .suggest { list-style: none; margin: 4px 0 0; padding: 4px; border: 1px solid var(--mat-sys-outline-variant); border-radius: 8px; max-width: 520px; box-shadow: 0 4px 16px rgb(0 0 0 / 0.12); }
    .suggest li { padding: 5px 8px; border-radius: 6px; cursor: pointer; display: flex; gap: 12px; justify-content: space-between; }
    .suggest li.active, .suggest li:hover { background: var(--mat-sys-secondary-container); }
    .suggest span { color: var(--mat-sys-on-surface-variant); font-size: 12px; }
    .cheat { color: var(--mat-sys-on-surface-variant); font-size: 12px; margin: 8px 2px; }
    code, kbd { background: var(--mat-sys-surface-container); padding: 1px 4px; border-radius: 4px; }
    .chips { display: flex; flex-wrap: wrap; gap: 6px; min-height: 26px; }
    .chip { background: var(--mat-sys-secondary-container); border-radius: 999px; padding: 3px 10px; font-size: 12px; }
    .chip.sort { background: var(--mat-sys-tertiary-container); }
    .chip.bad { background: var(--mat-sys-error-container); }
    .error { color: var(--mat-sys-error); }
    table { width: 100%; border-collapse: collapse; margin-top: 12px; font-size: 13px; }
    th { text-align: left; color: var(--mat-sys-on-surface-variant); font-weight: 500; border-bottom: 1px solid var(--mat-sys-outline-variant); padding: 6px 8px; }
    td { padding: 6px 8px; border-bottom: 1px solid var(--mat-sys-surface-container); }
    tbody tr { cursor: pointer; }
    tbody tr:hover { background: var(--mat-sys-surface-container-low); }
    .empty { text-align: center; padding: 32px; color: var(--mat-sys-on-surface-variant); }
    .more { margin: 12px 0; }
    @media (max-width: 900px) {
      .bar { flex-wrap: wrap; padding: 4px 10px; }
      .prompt { display: none; }
      input { min-width: 0; flex-basis: 100%; }
      .count { font-size: 12px; }
      .suggest { max-width: none; }
      .cheat { display: none; }
      table { display: block; overflow-x: auto; white-space: nowrap; }
    }
  `,
})
export class ProtoBrowseA {
  protected readonly store = inject(ProtoBrowseStore);
  protected readonly text = signal('');
  protected readonly open = signal(false);
  protected readonly active = signal(0);
  private timer: ReturnType<typeof setTimeout> | undefined;
  private seeded = false;

  constructor() {
    // The line is the source of truth once typed in; it is filled from the URL once, when the type arrives.
    effect(() => {
      if (this.store.type() && !this.seeded) {
        this.seeded = true;
        this.text.set(this.serialize(this.store.state()));
      }
    });
  }

  protected readonly suggestions = computed<Suggestion[]>(() => {
    const token = /(\S*)$/.exec(this.text())?.[1] ?? '';
    const split = this.splitToken(token);
    if (!split) {
      const lower = token.toLowerCase();
      const props = this.store
        .filterable()
        .filter((p) => p.name.toLowerCase().startsWith(lower) || p.label.toLowerCase().startsWith(lower))
        .map((p) => ({
          text: p.name + ':',
          hint: `${p.label} · ${isRelationshipProperty(p) ? 'relationship' : p.datatype.toLowerCase()}${p.facet ? ' · has known values' : ''}`,
          insert: p.name + ':',
        }));
      return [...props, ...('sort:'.startsWith(lower) ? [{ text: 'sort:', hint: 'order the results', insert: 'sort:' }] : [])].slice(0, 8);
    }
    const [name, symbol, partial] = split;
    if (name === 'sort') {
      return this.store
        .filterable()
        .flatMap((p) => [p.name, '-' + p.name])
        .filter((v) => v.startsWith(partial))
        .map((v) => ({ text: v, hint: v.startsWith('-') ? 'descending' : 'ascending', insert: `sort:${v} ` }))
        .slice(0, 8);
    }
    const last = partial.split(',').pop() ?? '';
    const prefix = partial.slice(0, partial.length - last.length);
    const known = [
      ...(this.store.facets()[name] ?? []).map((b) => ({ value: b.value, hint: `${b.count} match` })),
      ...(this.store.facets()[name] ? [] : [...(this.store.lookups()[name]?.values() ?? [])].map((value) => ({ value, hint: '' }))),
      { value: 'none', hint: 'has no value' },
      { value: 'any', hint: 'has a value' },
    ];
    return known
      .filter((k) => k.value.toLowerCase().startsWith(last.replace(/"/g, '').toLowerCase()))
      .map((k) => {
        const quoted = /\s/.test(k.value) ? `"${k.value}"` : k.value;
        return { text: quoted, hint: k.hint, insert: `${name}${symbol}${prefix}${quoted} ` };
      })
      .slice(0, 8);
  });

  protected typed(value: string): void {
    this.text.set(value);
    this.active.set(0);
    this.open.set(true);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.store.update(this.parse(value)), 250);
  }

  protected key(event: KeyboardEvent, box: HTMLInputElement): void {
    const list = this.suggestions();
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      this.active.update((i) => (i + (event.key === 'ArrowDown' ? 1 : -1) + list.length) % Math.max(list.length, 1));
    } else if ((event.key === 'Tab' || event.key === 'Enter') && this.open() && list[this.active()]) {
      event.preventDefault();
      this.pick(list[this.active()], box);
    } else if (event.key === 'Escape') {
      this.open.set(false);
    }
  }

  protected pick(s: Suggestion, box: HTMLInputElement): void {
    const next = this.text().replace(/(\S*)$/, s.insert);
    box.value = next;
    this.typed(next);
  }

  protected say(c: FilterClause): string {
    return phrase(this.store, c);
  }

  protected isBad(c: FilterClause): boolean {
    return this.store.error()?.violations.some((v) => v.property === c.property) ?? false;
  }

  private splitToken(token: string): [string, string, string] | null {
    for (const [symbol] of OPS) {
      const at = token.indexOf(symbol);
      if (at > 0 && /^[A-Za-z_][\w-]*$/.test(token.slice(0, at))) {
        return [token.slice(0, at), symbol, token.slice(at + symbol.length)];
      }
    }
    return null;
  }

  private parse(text: string): Partial<BrowseQueryState> {
    const words: string[] = [];
    const filters: FilterClause[] = [];
    const sort: SortKey[] = [];
    const tokens = text.match(TOKEN) ?? [];
    // A word still being typed that could become a property name is not sent as free text yet.
    const pending = /\S$/.test(text) ? tokens[tokens.length - 1] : null;
    for (const token of tokens) {
      const split = this.splitToken(token);
      if (token === pending && !split && this.store.filterable().some((p) => p.name.toLowerCase().startsWith(token.toLowerCase()))) {
        continue;
      }
      const property = split && (split[0] === 'sort' || this.store.property(split[0]));
      if (!split || !property || split[2] === '') {
        words.push(token.replace(/"/g, ''));
        continue;
      }
      const [name, symbol, raw] = split;
      if (name === 'sort') {
        sort.push(...raw.split(',').map((s): SortKey => (s.startsWith('-') ? { property: s.slice(1), direction: 'desc' } : { property: s, direction: 'asc' })));
        continue;
      }
      const values = (raw.match(/"[^"]*"|[^,]+/g) ?? []).map((v) => this.store.idFor(name, v.replace(/"/g, '')));
      const op = OPS.find(([s]) => s === symbol)![1];
      if (op === 'eq' && raw === 'none') {
        filters.push({ property: name, op: 'isnull' });
      } else if (op === 'eq' && raw === 'any') {
        filters.push({ property: name, op: 'notnull' });
      } else if (op === 'eq' && values.length > 1) {
        filters.push({ property: name, op: 'in', value: values });
      } else {
        filters.push({ property: name, op, value: values[0] });
      }
    }
    return { q: words.length ? words.join(' ') : undefined, filters, sort };
  }

  private serialize(state: BrowseQueryState): string {
    const quote = (v: string) => (/\s/.test(v) ? `"${v}"` : v);
    const parts = state.filters.map((c) => {
      if (c.op === 'isnull' || c.op === 'notnull') {
        return `${c.property}:${c.op === 'isnull' ? 'none' : 'any'}`;
      }
      const values = (Array.isArray(c.value) ? c.value : [c.value as string]).map((v) => quote(this.store.label(c.property, v)));
      const symbol = c.op === 'in' ? ':' : (OPS.find(([, op]) => op === c.op)?.[0] ?? ':');
      return `${c.property}${symbol}${values.join(',')}`;
    });
    if (state.sort.length) {
      parts.push('sort:' + state.sort.map((s) => (s.direction === 'desc' ? '-' : '') + s.property).join(','));
    }
    return [state.q ?? '', ...parts].filter(Boolean).join(' ') + (state.q || parts.length ? ' ' : '');
  }
}
