import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Single, consistent data-loading hook.
 *
 * Why: every page previously hand-rolled `useEffect` + three `useState` calls
 * and each one behaved slightly differently — some swallowed errors with
 * `console.log`, some never cleared the error, some state-set after unmount.
 * This keeps the existing `api` axios instance as the fetcher (no new data
 * layer, no new state library) and only standardises the lifecycle.
 *
 * @param {() => Promise<any>} fetcher  must return the value to store
 * @param {Array} deps                  re-fetch trigger list
 */
export const useAsyncData = (fetcher, deps = []) => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const requestId = useRef(0);
  const mounted = useRef(true);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const load = useCallback(async () => {
    const id = requestId.current + 1;
    requestId.current = id;

    setLoading(true);
    setError(null);

    try {
      const result = await fetcherRef.current();
      if (mounted.current && requestId.current === id) {
        setData(result);
        setLoading(false);
      }
      return result;
    } catch (err) {
      if (mounted.current && requestId.current === id) {
        setError(err);
        setLoading(false);
      }
      return undefined;
    }
  }, []);

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return { data, loading, error, reload: load, setData };
};

export default useAsyncData;
