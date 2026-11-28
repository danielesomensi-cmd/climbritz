/**
 * Regression test for the A019 redirect loop (P0 hotfix).
 *
 * Symptom: post-login the user oscillated between /sign-in and /dashboard
 * because the backend on Railway lacked Clerk env vars, returned 401 on
 * every authenticated request, and the frontend's redirect-to-/sign-in
 * fallback fired even though Clerk reported an active session.
 *
 * Fix: only redirect to /sign-in when Clerk has hydrated AND confirms
 * the user is signed out (window.Clerk.user === null). Otherwise throw
 * the ApiError so the page can surface the misconfiguration instead of
 * cycling through the auth flow.
 */

describe('apiFetch — 401 handling (A019 redirect-loop hotfix)', () => {
  const originalLocation = window.location;
  let hrefSetter: jest.Mock;

  beforeEach(() => {
    jest.resetModules();
    // Replace window.location with a mock so we can detect redirects
    // without actually navigating in jsdom.
    hrefSetter = jest.fn();
    delete (window as unknown as { location?: Location }).location;
    (window as unknown as { location: Partial<Location> }).location = {
      ...originalLocation,
      get href() {
        return originalLocation.href;
      },
      set href(v: string) {
        hrefSetter(v);
      },
    } as Location;

    global.fetch = jest.fn();
  });

  afterEach(() => {
    delete (window as unknown as { location?: Location }).location;
    (window as unknown as { location: Location }).location = originalLocation;
    delete (window as unknown as { Clerk?: unknown }).Clerk;
  });

  function mock401(): void {
    (global.fetch as jest.Mock).mockResolvedValue({
      status: 401,
      ok: false,
      json: async () => ({ detail: 'unauthorized' }),
    });
  }

  it('redirects to /sign-in when Clerk reports user is signed out', async () => {
    // Clerk hydrated, no user → genuinely signed out.
    (window as unknown as { Clerk: { user: null } }).Clerk = { user: null };
    mock401();

    const { getVideos } = await import('../api');

    await expect(getVideos()).rejects.toThrow(/Session expired/);
    expect(hrefSetter).toHaveBeenCalledWith('/sign-in');
  });

  it('does NOT redirect when Clerk session is active (regression: no /sign-in ↔ /dashboard loop)', async () => {
    // Clerk hydrated, active user. A 401 here means the backend is
    // misconfigured — redirecting would loop because Clerk would just
    // bounce the active user back to a protected page.
    (window as unknown as { Clerk: { user: { id: string } } }).Clerk = {
      user: { id: 'user_test_123' },
    };
    mock401();

    const { getVideos } = await import('../api');

    await expect(getVideos()).rejects.toThrow(/active session/i);
    expect(hrefSetter).not.toHaveBeenCalled();
  });

  it('does NOT redirect when Clerk has not hydrated yet (window.Clerk undefined)', async () => {
    // Clerk hasn't loaded — we don't know auth state. Surfacing the
    // error is safer than redirecting (avoids racing the Clerk hydrate).
    delete (window as unknown as { Clerk?: unknown }).Clerk;
    mock401();

    const { getVideos } = await import('../api');

    await expect(getVideos()).rejects.toThrow(/active session/i);
    expect(hrefSetter).not.toHaveBeenCalled();
  });

  it('retries once on first 401 before deciding', async () => {
    (window as unknown as { Clerk: { user: null } }).Clerk = { user: null };
    mock401();

    const { getVideos } = await import('../api');

    await expect(getVideos()).rejects.toThrow();
    // Two fetches: initial + retry. Then redirect logic fires.
    expect(global.fetch).toHaveBeenCalledTimes(2);
    expect(hrefSetter).toHaveBeenCalledWith('/sign-in');
  });

  describe('public endpoints (guest feedback)', () => {
    it('PUTs only the changed key, with no Authorization header for a guest', async () => {
      (global.fetch as jest.Mock).mockResolvedValue({
        status: 200,
        ok: true,
        json: async () => ({ generation_id: 'G1', rating: 'up', perceived_difficulty: null }),
      });
      const { sendGenerationFeedback } = await import('../api');
      const res = await sendGenerationFeedback('G1', { rating: 'up' });
      expect(res.rating).toBe('up');
      const [url, init] = (global.fetch as jest.Mock).mock.calls[0];
      expect(url).toMatch(/\/api\/climbs\/generations\/G1\/feedback$/);
      expect(init.method).toBe('PUT');
      expect(JSON.parse(init.body)).toEqual({ rating: 'up' });
      expect(init.headers.Authorization).toBeUndefined();
    });

    it('sends an explicit null to clear an answer', async () => {
      (global.fetch as jest.Mock).mockResolvedValue({
        status: 200,
        ok: true,
        json: async () => ({ generation_id: 'G1', rating: null, perceived_difficulty: null }),
      });
      const { sendGenerationFeedback } = await import('../api');
      await sendGenerationFeedback('G1', { perceived_difficulty: null });
      const [, init] = (global.fetch as jest.Mock).mock.calls[0];
      expect(JSON.parse(init.body)).toEqual({ perceived_difficulty: null });
    });

    it('attaches the Clerk token when signed in', async () => {
      (window as unknown as { Clerk: unknown }).Clerk = {
        user: { id: 'u1' },
        session: { getToken: async () => 'jwt-123' },
      };
      (global.fetch as jest.Mock).mockResolvedValue({
        status: 200,
        ok: true,
        json: async () => ({ generation_id: 'G1', rating: 'down', perceived_difficulty: null }),
      });
      const { sendGenerationFeedback } = await import('../api');
      await sendGenerationFeedback('G1', { rating: 'down' });
      const [, init] = (global.fetch as jest.Mock).mock.calls[0];
      expect(init.headers.Authorization).toBe('Bearer jwt-123');
    });

    it('a 401 never bounces a guest to /sign-in and is not retried', async () => {
      (window as unknown as { Clerk: unknown }).Clerk = { user: null, session: null };
      mock401();
      const { sendGenerationFeedback, ApiError } = await import('../api');
      await expect(sendGenerationFeedback('G1', { rating: 'up' })).rejects.toBeInstanceOf(ApiError);
      expect(hrefSetter).not.toHaveBeenCalled();
      expect(global.fetch).toHaveBeenCalledTimes(1);
      expect(window.sessionStorage.getItem('climbritz:auth:return-to')).toBeNull();
    });

    it('surfaces a 404 for an unknown generation as an ApiError', async () => {
      (global.fetch as jest.Mock).mockResolvedValue({
        status: 404,
        ok: false,
        json: async () => ({ detail: 'Generation not found' }),
      });
      const { sendGenerationFeedback } = await import('../api');
      await expect(sendGenerationFeedback('nope', { rating: 'up' })).rejects.toMatchObject({
        status: 404,
      });
    });
  });
});
