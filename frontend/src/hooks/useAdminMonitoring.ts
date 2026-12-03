"use client";

import { useCallback, useState } from "react";
import { useAsyncResource } from "./useAsyncResource";
import { monitoringApi, type MonitoringErrorItem } from "@/lib/api/monitoring";
import { serviceDownMessage } from "@/lib/api/errorMessages";

/**
 * Hooks de l'écran « Santé » — l'état de la plateforme côté administration.
 *
 * L'écran ne montre pas des métadonnées : il répond à « la plateforme
 * va-t-elle bien ? » et « qu'est-ce qui attend une intervention ? ».
 */
export function useAdminMonitoring() {
  const fetcher = useCallback(() => monitoringApi.summary(), []);
  return useAsyncResource(fetcher, serviceDownMessage());
}

export function useAdminErrors(resolved: "pending" | "resolved" | "all" = "pending") {
  const [page, setPage] = useState(1);
  const fetcher = useCallback(
    () => monitoringApi.errors({ resolved, page, limit: 20 }),
    [resolved, page],
  );
  const resource = useAsyncResource(fetcher, serviceDownMessage());
  return { ...resource, page, setPage };
}

export async function resolveError(id: string): Promise<void> {
  await monitoringApi.resolve(id);
}

export type { MonitoringErrorItem };
