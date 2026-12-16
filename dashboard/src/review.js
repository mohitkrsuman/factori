import { useCallback, useEffect, useState } from "react";

async function getJson(url, fallbackError) {
  const response = await fetch(url);
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || fallbackError);
  return body;
}

export function usePulls() {
  const [pulls, setPulls] = useState(null);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setRefreshing(true);
    setError("");
    try {
      setPulls(await getJson("/api/pulls", "Could not load pull requests"));
    } catch (err) {
      setError(err.message);
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return { pulls, error, refreshing, reload: load };
}

export function usePull(id) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const body = await getJson(`/api/pulls/${id}`, "That pull request was not found");
    setData(body);
    return body;
  }, [id]);

  const reload = useCallback(() => {
    setError("");
    load().catch((err) => setError(err.message));
  }, [load]);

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

  return { data, error, reload };
}

export function lineAnchor(file, line) {
  return `line-${String(file).replaceAll("/", "-")}-${line}`;
}

export function fileAnchor(file) {
  return `file-${String(file).replace(/[^A-Za-z0-9_-]/g, "-")}`;
}

export function worstLcp(routes) {
  return [...(routes || [])]
    .filter((route) => route.lcpMs != null)
    .sort((a, b) => b.lcpMs - a.lcpMs)[0];
}
