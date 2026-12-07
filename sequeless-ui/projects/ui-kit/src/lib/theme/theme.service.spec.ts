/**
 * Contract under test (theme.service.ts): the service starts on amber and restores a stored id.
 * It sets the theme's tokens as inline custom properties, removes the previous theme's, and sets `data-brand`.
 * It stores the id under sq-theme and keeps working when sessionStorage throws.
 */
import { TestBed } from '@angular/core/testing';
import { SqThemeService } from './theme.service';

function root(): HTMLElement {
  return document.documentElement;
}

describe('SqThemeService', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    sessionStorage.clear();
    root().removeAttribute('style');
    root().removeAttribute('data-brand');
  });

  it('starts on amber with empty storage', () => {
    sessionStorage.clear();
    const service = TestBed.inject(SqThemeService);
    expect(service.current().id).toBe('amber');
    expect(root().dataset['brand']).toBe('amber');
    expect(root().style.getPropertyValue('--sq-brand-600')).toBe('');
  });

  it('restores a stored theme and sets its inline tokens', () => {
    sessionStorage.setItem('sq-theme', 'iris');
    const service = TestBed.inject(SqThemeService);
    expect(service.current().id).toBe('iris');
    expect(root().style.getPropertyValue('--sq-brand-600')).toBe('var(--sq-iris-600)');
  });

  it("select removes the previous theme's inline tokens", () => {
    const service = TestBed.inject(SqThemeService);
    service.select('iris');
    expect(root().style.getPropertyValue('--sq-brand-600')).toBe('var(--sq-iris-600)');
    service.select('amber');
    expect(root().style.getPropertyValue('--sq-brand-600')).toBe('');
    expect(root().style.getPropertyValue('--sq-warning')).toBe('');
  });

  it('an unknown id selects amber', () => {
    const service = TestBed.inject(SqThemeService);
    service.select('mint');
    service.select('no-such-theme');
    expect(service.current().id).toBe('amber');
    expect(root().dataset['brand']).toBe('amber');
  });

  it('stores the id under sq-theme', () => {
    const service = TestBed.inject(SqThemeService);
    service.select('paper');
    expect(sessionStorage.getItem('sq-theme')).toBe('paper');
  });

  it('ignores the legacy prototype storage key', () => {
    sessionStorage.setItem('sq-' + 'prototype-brand', 'iris');
    const service = TestBed.inject(SqThemeService);
    expect(service.current().id).toBe('amber');
  });

  it('sets data-brand', () => {
    const service = TestBed.inject(SqThemeService);
    service.select('rose');
    expect(root().dataset['brand']).toBe('rose');
  });

  it('survives a throwing sessionStorage', () => {
    const storage: Storage = Object.getPrototypeOf(sessionStorage);
    vi.spyOn(storage, 'getItem').mockImplementation(() => {
      throw new Error('storage blocked');
    });
    vi.spyOn(storage, 'setItem').mockImplementation(() => {
      throw new Error('storage blocked');
    });
    const service = TestBed.inject(SqThemeService);
    expect(() => service.select('iris')).not.toThrow();
    expect(service.current().id).toBe('iris');
  });
});
