/**
 * Contract under test (logo-mark.ts): `SqLogoMark` (selector `sq-logo-mark`) has no inputs. It
 * renders one SVG with a rounded square filled by `--sq-brand-mark` (through the fill attribute)
 * and three circles, which follow the theme's mark colours.
 */
import { TestBed } from '@angular/core/testing';
import { SqLogoMark } from './logo-mark';

describe('SqLogoMark', () => {
  it('renders an svg with three circles and the brand-mark fill', () => {
    TestBed.configureTestingModule({ imports: [SqLogoMark] });
    const fixture = TestBed.createComponent(SqLogoMark);
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('svg')).not.toBeNull();
    expect(el.querySelectorAll('svg circle').length).toBe(3);
    expect(el.querySelector('svg rect')?.getAttribute('fill')).toBe('var(--sq-brand-mark)');
  });
});
