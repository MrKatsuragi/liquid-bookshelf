let refreshPromise = null;

const authFailurePattern = /jwt|session not found|invalid.*token|invalid.*session|token.*expired|session.*expired|not yet valid|issued at/i;

function getErrorText(error) {
  return `${error?.code || ''} ${error?.message || ''} ${error?.details || ''} ${error?.hint || ''}`;
}

export function isAuthSessionError(error) {
  if (!error) return false;
  const text = getErrorText(error);
  return error.code === 'PGRST301'
    || error.code === '401'
    || (error.code === '403' && /session|jwt|token|auth/i.test(text))
    || authFailurePattern.test(text);
}

function decodeJwtPayload(token) {
  if (typeof token !== 'string') return null;
  const encodedPayload = token.split('.')[1];
  if (!encodedPayload) return null;

  try {
    const normalized = encodedPayload.replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=');
    const decoded = typeof atob === 'function'
      ? atob(padded)
      : Buffer.from(padded, 'base64').toString('utf8');
    return JSON.parse(decoded);
  } catch {
    return null;
  }
}

export function getJwtClockDiagnostics(token, nowMs = Date.now()) {
  const payload = decodeJwtPayload(token);
  if (!payload) return null;

  const nowSeconds = Math.floor(nowMs / 1000);
  const diagnostics = {
    nowMs,
    nowSeconds,
    jwtIatSeconds: Number.isFinite(Number(payload.iat)) ? Number(payload.iat) : null,
    jwtExpSeconds: Number.isFinite(Number(payload.exp)) ? Number(payload.exp) : null,
    jwtNbfSeconds: Number.isFinite(Number(payload.nbf)) ? Number(payload.nbf) : null,
  };
  diagnostics.differenceSeconds = diagnostics.jwtIatSeconds === null
    ? null
    : nowSeconds - diagnostics.jwtIatSeconds;
  return diagnostics;
}

export function isLikelyClockSkew(error, diagnostics) {
  if (!error || !diagnostics) return false;
  if (!/(issued at|not yet valid|iat|clock)/i.test(getErrorText(error))) return false;

  return (diagnostics.differenceSeconds !== null && diagnostics.differenceSeconds < -30)
    || (diagnostics.jwtNbfSeconds !== null && diagnostics.jwtNbfSeconds > diagnostics.nowSeconds + 30);
}

export function logJwtClockDiagnostics(session, error, context = 'protected-request') {
  if (process.env.NODE_ENV !== 'development') return null;
  const diagnostics = getJwtClockDiagnostics(session?.access_token);
  if (!diagnostics) return null;

  console.warn('[Bookshelf auth] JWT clock diagnostics', {
    context,
    ...diagnostics,
    errorCode: error?.code || '',
    errorMessage: error?.message || '',
  });
  return diagnostics;
}

async function refreshSessionOnce(supabase) {
  if (!refreshPromise) {
    refreshPromise = supabase.auth.refreshSession()
      .then(({ data, error }) => ({ session: data?.session || null, error: error || null }))
      .catch((error) => ({ session: null, error }))
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

export async function withAuthRetry(supabase, operation, { context = 'protected-request' } = {}) {
  let firstResult;
  try {
    firstResult = await operation();
  } catch (error) {
    firstResult = { data: null, error };
  }

  if (!firstResult?.error || !isAuthSessionError(firstResult.error)) return firstResult;

  const { data: sessionData } = await supabase.auth.getSession().catch(() => ({ data: null }));
  const diagnostics = logJwtClockDiagnostics(sessionData?.session, firstResult.error, context);
  const refreshResult = await refreshSessionOnce(supabase);

  if (!refreshResult.session) {
    return {
      ...firstResult,
      authRecovery: {
        attempted: true,
        refreshed: false,
        failed: true,
        clockSkew: isLikelyClockSkew(firstResult.error, diagnostics),
        error: refreshResult.error || firstResult.error,
      },
    };
  }

  let retryResult;
  try {
    retryResult = await operation();
  } catch (error) {
    retryResult = { data: null, error };
  }

  return {
    ...retryResult,
    authRecovery: {
      attempted: true,
      refreshed: true,
      failed: Boolean(retryResult?.error && isAuthSessionError(retryResult.error)),
      clockSkew: isLikelyClockSkew(firstResult.error, diagnostics),
      originalError: firstResult.error,
    },
  };
}
