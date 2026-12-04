"use client";
import useSWR from "swr";
import { fetcher } from "@/lib/client/api";
import { DEFAULT_SETTINGS, type AppSettings } from "@/lib/settings-shared";

export function useSettings() {
  const { data, mutate, isLoading } = useSWR<{ settings: AppSettings }>("/api/settings", fetcher, { revalidateOnFocus: false });
  return { settings: data?.settings ?? DEFAULT_SETTINGS, loaded: !!data, isLoading, mutate };
}
