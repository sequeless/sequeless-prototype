import { BreakpointObserver } from '@angular/cdk/layout';
import { Component, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterOutlet, RouterLink, RouterLinkActive } from '@angular/router';
import { MatSidenavModule } from '@angular/material/sidenav';
import { MatListModule } from '@angular/material/list';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { SqLogoMark, SqThemeService } from '@sequeless/ui-kit';
import { map } from 'rxjs';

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
  // PROTOTYPE: the themes, the current one and where it is kept all live in SqThemeService (ui-kit).
  protected readonly theming = inject(SqThemeService);

  /** Phones and narrow tablets: the menu overlays the page and starts closed. */
  protected readonly mobile = toSignal(
    inject(BreakpointObserver).observe('(max-width: 900px)').pipe(map((state) => state.matches)),
    { initialValue: false },
  );
  protected readonly open = signal(true);

  constructor() {
    effect(() => this.open.set(!this.mobile()));
  }

  protected navigated(): void {
    if (this.mobile()) {
      this.open.set(false);
    }
  }
}
