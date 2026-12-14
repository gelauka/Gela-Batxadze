import { useCallback, useEffect, useState } from 'react';
import { api } from './api.js';
import { useI18n } from './i18n.jsx';

/** Debounce a fast-changing value (search inputs) before it hits the API. */
export function useDebounced(value, delay = 300) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(id);
  }, [value, delay]);
  return debounced;
}

/** Small data hook: GET a path, expose loading/error and a reload(). */
export function useApi(path, deps = []) {
  const [state, setState] = useState({ data: null, loading: true, error: null });
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!path) {
      setState({ data: null, loading: false, error: null });
      return undefined;
    }
    let alive = true;
    const controller = new AbortController();
    setState((prev) => ({ ...prev, loading: true }));
    api
      .get(path, { signal: controller.signal })
      .then((data) => {
        if (alive) setState({ data, loading: false, error: null });
      })
      .catch((error) => {
        if (!alive || error?.name === 'AbortError') return;
        setState({ data: null, loading: false, error });
      });
    return () => {
      alive = false;
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, tick, ...deps]);

  const reload = useCallback(() => setTick((value) => value + 1), []);
  return { ...state, reload };
}

/** Translate API errors into something a user can read. */
export function useErrorText() {
  const { t } = useI18n();
  return useCallback(
    (error) => {
      if (!error) return '';
      if (error.message === 'err.network' || error.status === 0) return t('err.network');
      if (error.status === 403) return t('err.forbidden');
      if (error.status === 401) return t('err.unauthorized');
      return error.message || t('err.generic');
    },
    [t]
  );
}
