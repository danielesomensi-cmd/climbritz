import {
  RETURN_TO_KEY,
  RETURN_TO_TTL_MS,
  consumeReturnTo,
  isAuthPath,
  sanitizeReturnTo,
  saveReturnTo,
} from '../return-to';

describe('return-to (guest mode)', () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    jest.restoreAllMocks();
  });

  describe('sanitizeReturnTo', () => {
    it.each([
      '/discover',
      '/discover/detail?id=abc&angle=40',
      '/generate',
      '/my-problems/detail?id=x',
      '/',
    ])('accepts the in-app path %s', (path) => {
      expect(sanitizeReturnTo(path)).toBe(path);
    });

    it.each([
      ['protocol-relative', '//evil.example/x'],
      ['backslash protocol-relative', '/\\evil.example'],
      ['backslash later in the path', '/a\\b'],
      ['absolute https URL', 'https://evil.example/'],
      ['javascript: URL', 'javascript:alert(1)'],
      ['capacitor URL', 'capacitor://app.climbritz.app/discover'],
      ['relative path', 'discover'],
      ['empty string', ''],
      ['control character', '/disc\nover'],
      ['sign-in itself', '/sign-in'],
      ['sign-in with trailing slash + hash', '/sign-in/#/factor-one'],
      ['sign-up', '/sign-up?x=1'],
      ['legacy login', '/login'],
      ['over-long path', `/${'a'.repeat(600)}`],
    ])('rejects %s', (_label, value) => {
      expect(sanitizeReturnTo(value)).toBeNull();
    });

    it.each([null, undefined, 42, {}, ['/discover']])('rejects non-string %p', (value) => {
      expect(sanitizeReturnTo(value)).toBeNull();
    });
  });

  it('isAuthPath tolerates static-export suffixes', () => {
    expect(isAuthPath('/sign-in')).toBe(true);
    expect(isAuthPath('/sign-in/')).toBe(true);
    expect(isAuthPath('/sign-up.html')).toBe(true);
    expect(isAuthPath('/discover')).toBe(false);
    expect(isAuthPath('/')).toBe(false);
    expect(isAuthPath(null)).toBe(false);
  });

  it('round-trips a saved path once, then it is gone', () => {
    saveReturnTo('/discover/detail?id=abc&angle=40');
    expect(consumeReturnTo()).toBe('/discover/detail?id=abc&angle=40');
    expect(consumeReturnTo()).toBeNull();
  });

  it('saving "/" or an unsafe target clears an older target', () => {
    saveReturnTo('/generate');
    saveReturnTo('/');
    expect(consumeReturnTo()).toBeNull();

    saveReturnTo('/generate');
    saveReturnTo('//evil.example');
    expect(consumeReturnTo()).toBeNull();
  });

  it('expires after the TTL', () => {
    const now = Date.now();
    jest.spyOn(Date, 'now').mockReturnValue(now);
    saveReturnTo('/generate');
    jest.spyOn(Date, 'now').mockReturnValue(now + RETURN_TO_TTL_MS + 1);
    expect(consumeReturnTo()).toBeNull();
  });

  it('re-validates what it reads: a tampered slot never yields an external URL', () => {
    window.sessionStorage.setItem(
      RETURN_TO_KEY,
      JSON.stringify({ path: '//evil.example', at: Date.now() }),
    );
    expect(consumeReturnTo()).toBeNull();

    window.sessionStorage.setItem(RETURN_TO_KEY, 'not json');
    expect(consumeReturnTo()).toBeNull();

    window.sessionStorage.setItem(RETURN_TO_KEY, JSON.stringify({ path: '/generate' }));
    expect(consumeReturnTo()).toBeNull();
  });
});
