"use client";
import useSWR from "swr";
import { fetcher } from "./api";
import type { CatalogProduct } from "@/components/product-picker";

export function useProducts(includeArchived = false) {
  const { data, error, isLoading, mutate } = useSWR<{ products: CatalogProduct[] }>(`/api/products${includeArchived ? "?archived=1" : ""}`, fetcher);
  return { products: data?.products ?? [], error, isLoading, mutate };
}
