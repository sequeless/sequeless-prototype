import { BreakpointObserver } from '@angular/cdk/layout';
import { Component, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterOutlet, RouterLink, RouterLinkActive } from '@angular/router';
import { MatSidenavModule } from '@angular/material/sidenav';
import { MatListModule } from '@angular/material/list';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { SqLogoMark } from '@sequeless/ui-kit';
import { map } from 'rxjs';

type Brand = 'iris' | 'amber' | 'paper';
const BRAND_KEY = 'sq-prototype-brand';

@Component({
  imports: [RouterOutlet, RouterLink, RouterLinkActive, MatSidenavModule, MatListModule, MatIconModule, MatButtonModule, SqLogoMark],
  selector: 'app-root',
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App {
  protected readonly navLinks = [
    { path: '/objects', label: 'Objects', icon: 'view_list' },
    { path: '/ontology', label: 'Ontology', icon: 'schema' },
    { path: '/automation', label: 'Automation', icon: 'bolt' },
    // PROTOTYPE: the living reference for the design system.
    { path: '/design-system', label: 'Design system', icon: 'palette' },
  ];
  // PROTOTYPE: the theme choice is kept for the browser tab only, so a reload does not lose it.
  protected readonly themes: readonly { key: Brand; label: string; dot: string }[] = [
    { key: 'iris', label: 'Iris', dot: '#4b3fd6' },
    { key: 'amber', label: 'Amber', dot: '#f2a93b' },
    { key: 'paper', label: 'Paper', dot: '#14162b' },
  ];

  /** Phones and narrow tablets: the menu overlays the page and starts closed. */
  protected readonly mobile = toSignal(
    inject(BreakpointObserver).observe('(max-width: 900px)').pipe(map((state) => state.matches)),
    { initialValue: false },
  );
  protected readonly open = signal(true);
  protected readonly brand = signal<Brand>((['iris', 'amber', 'paper'] as const).find((b) => b === sessionStorage.getItem(BRAND_KEY)) ?? 'iris');

  constructor() {
    effect(() => this.open.set(!this.mobile()));
    effect(() => {
      document.documentElement.dataset['brand'] = this.brand();
      sessionStorage.setItem(BRAND_KEY, this.brand());
    });
  }

  protected setBrand(brand: Brand): void {
    this.brand.set(brand);
  }

  protected navigated(): void {
    if (this.mobile()) {
      this.open.set(false);
    }
  }
}
