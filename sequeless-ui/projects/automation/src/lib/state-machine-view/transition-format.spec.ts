/**
 * Contract under test (state-machine-view/transition-format.ts): `compactDuration(iso)` shows an ISO-8601 duration
 * compactly ("PT72H" -> "72h", "P3DT4H" -> "3d 4h"). A value that cannot be parsed, such as one with months
 * ("P1M"), is returned as written.
 */
import { compactDuration } from './transition-format';

describe('compactDuration', () => {
  it('shows hours only', () => {
    expect(compactDuration('PT72H')).toBe('72h');
  });

  it('combines days and hours', () => {
    expect(compactDuration('P3DT4H')).toBe('3d 4h');
  });

  it('returns an unparseable duration as written', () => {
    expect(compactDuration('P1M')).toBe('P1M');
  });
});
