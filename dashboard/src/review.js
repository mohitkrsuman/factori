import { useCallback, useEffect, useState } from "react";

export function usePull(id) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const response = await fetch(`/api/pulls/${id}`);
    if (!response.ok) throw new Error("That pull request was not found");
    const body = await response.json();
    setData(body);
    return body;
  }, [id]);

  useEffect(() => {
    let stop = false;
    load().catch((err) => {
      if (!stop) setError(err.message);
    });
    return () => {
      stop = true;
    };
  }, [load]);

  useEffect(() => {
    if (data?.status !== "running" && data?.status !== "pending") return undefined;
    const timer = setInterval(() => {
      load().catch((err) => setError(err.message));
    }, 8000);
    return () => clearInterval(timer);
  }, [data?.status, load]);

  return { data, error, reload: load };
}

export function lineAnchor(file, line) {
  return `line-${String(file).replaceAll("/", "-")}-${line}`;
}

export function worstLcp(routes) {
  return [...(routes || [])]
    .filter((route) => route.lcpMs != null)
    .sort((a, b) => b.lcpMs - a.lcpMs)[0];
}
