"use client";

import { useState, useEffect, useRef } from "react";
import { apiFetch, apiFetchDeduped } from "@/lib/api-client";

interface ApiResponse<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
  refetch: () => void;
}

const getApiErrorMessage = (data: any, fallback: string) =>
  data?.message ||
  data?.error ||
  data?.details?.message ||
  data?.errors?.[0]?.message ||
  fallback;

export function useApi<T>(
  url: string,
  options?: RequestInit,
  enabled = true,
): ApiResponse<T> {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const automaticallyFetchedUrl = useRef<string | null>(null);

  const fetchData = async () => {
    try {
      setLoading(true);
      setError(null);

      const requestInit = {
        headers: {
          "Content-Type": "application/json",
          ...options?.headers,
        },
        ...options,
      };

      const response =
        (requestInit.method || "GET").toUpperCase() === "GET"
          ? await apiFetchDeduped(url, requestInit)
          : await apiFetch(url, requestInit);

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(
          getApiErrorMessage(
            errorData,
            `HTTP error! status: ${response.status}`,
          ),
        );
      }

      const result = await response.json();
      setData(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "An error occurred");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!enabled) {
      setLoading(false);
      setError(null);
      return;
    }
    // React Strict Mode intentionally re-runs effects in development. Keep a
    // page-detail GET to one request while still allowing manual refetches.
    if (automaticallyFetchedUrl.current === url) return;
    automaticallyFetchedUrl.current = url;
    void fetchData();
  }, [enabled, url]);

  return { data, loading, error, refetch: fetchData };
}

export async function apiCall<T>(
  url: string,
  options?: RequestInit,
): Promise<{ data: T | null; error: string | null }> {
  try {
    const requestInit = {
      headers: {
        "Content-Type": "application/json",
        ...options?.headers,
      },
      ...options,
    };

    const response =
        (requestInit.method || "GET").toUpperCase() === "GET"
          ? await apiFetchDeduped(url, requestInit)
          : await apiFetch(url, requestInit);

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(
        getApiErrorMessage(errorData, `HTTP error! status: ${response.status}`),
      );
    }

    const data = await response.json();
    return { data, error: null };
  } catch (err) {
    return {
      data: null,
      error: err instanceof Error ? err.message : "An error occurred",
    };
  }
}
