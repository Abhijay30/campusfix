import { useEffect, useLayoutEffect, useRef, useState } from 'react';

/**
 * Loads data from an async function and tracks loading/error state.
 *   const { data, error, loading, reload, setData } = useApi(() => api.get(id), [id]);
 *
 * - `deps` must be plain serialisable values (ids, strings, numbers).
 * - The previous data stays visible while a new request runs, so lists
 *   don't flash empty when you change a filter.
 * - A response that arrives after the inputs changed (or after unmount) is
 *   ignored, so a slow old request can never overwrite newer data.
 */
export default function useApi(fetcher, deps = []) {
  const [reloadCount, setReloadCount] = useState(0);
  const [result, setResult] = useState({ key: null, data: null, error: null });

  // Always call the latest fetcher without making it an effect dependency.
  const fetcherRef = useRef(fetcher);
  useLayoutEffect(() => {
    fetcherRef.current = fetcher;
  });

  const requestKey = `${JSON.stringify(deps)}#${reloadCount}`;

  useEffect(() => {
    let active = true;
    fetcherRef.current().then(
      (data) => active && setResult({ key: requestKey, data, error: null }),
      (error) => active && setResult((prev) => ({ key: requestKey, data: prev.data, error }))
    );
    return () => {
      active = false;
    };
  }, [requestKey]);

  const loading = result.key !== requestKey;

  return {
    data: result.data,
    error: loading ? null : result.error,
    loading,
    reload: () => setReloadCount((n) => n + 1),
    setData: (data) => setResult((prev) => ({ ...prev, data })),
  };
}
