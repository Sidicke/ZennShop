"use client";

import { useCallback } from "react";
import { useAsyncResource } from "./useAsyncResource";
import { adminService } from "@/services/adminService";
import { serviceDownMessage } from "@/lib/api/errorMessages";
import type { AdminAnalyticsPeriod } from "@/types/admin";

/**
 * Hook client du trafic mesuré — la période globale du topbar pilote la
 * fenêtre de mesure (7 j → 7 jours, année → 365 jours).
 */
export function useAdminTraffic(period: AdminAnalyticsPeriod = "30_days") {
  const fetcher = useCallback(
    () => adminService.getTraffic(period),
    [period],
  );
  return useAsyncResource(fetcher, serviceDownMessage());
}
