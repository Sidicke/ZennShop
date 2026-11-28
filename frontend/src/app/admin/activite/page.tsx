"use client";

import { useCallback, useEffect, useState } from "react";
import { apiFetch } from "@/lib/api/http";
import { useAdminOverview } from "@/hooks/useAdminOverview";
import { RecentActivity } from "@/components/admin/overview/RecentActivity";

type AuditLogItem = {
  id: string;
  adminId: string;
  adminName: string;
  action: string;
  targetType: string | null;
  targetId: string | null;
  targetLabel: string | null;
  createdAt: string;
};

type AuditLogPage = {
  items: AuditLogItem[];
  total: number;
  page: number;
  totalPages: number;
};

export default function ActivitePage() {
  const { data, loading, error } = useAdminOverview();
  const [audit, setAudit] = useState<AuditLogPage | null>(null);
  const [q, setQ] = useState("");
  const [actionFilter, setActionFilter] = useState("");
  const [page, setPage] = useState(1);

  const loadLogs = useCallback(async () => {
    const params = new URLSearchParams({ page: String(page), limit: "20" });
    if (q.trim()) params.set("q", q.trim());
    if (actionFilter) params.set("action", actionFilter);
    const res = await apiFetch<AuditLogPage>(`/admin/audit-logs?${params.toString()}`);
    setAudit(res);
  }, [page, q, actionFilter]);

  useEffect(() => {
    void loadLogs().catch(() => {});
  }, [loadLogs]);

  if (loading) return <div className="p-8 text-center text-ink-500">Chargement du journal...</div>;
  if (error || !data) return <div className="p-8 text-center text-red-500">Erreur de chargement</div>;

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-ink-950">Journal d&apos;Activité &amp; Audit Admin</h1>
          <p className="text-sm text-ink-500">Historique des décisions administratives sensibles et événements plateforme.</p>
        </div>
        <button
          className="flex items-center gap-2 rounded-xl bg-midnight-950 px-4 py-2 text-xs font-semibold text-gold-300 transition-colors hover:bg-midnight-800 cursor-pointer"
          onClick={() => {
            const headers = "Date,Acteur,Description,Type\n";
            const rows = data.activity.map(e => `"${new Date(e.timestamp).toLocaleString()}","${e.actor}","${e.description}","${e.type}"`).join("\n");
            const blob = new Blob([headers + rows], { type: "text/csv" });
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.setAttribute("href", url);
            a.setAttribute("download", "journal-activite.csv");
            a.click();
          }}
        >
          Exporter CSV
        </button>
      </div>

      <section className="rounded-2xl border border-line bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-ink-950">Décisions administratives tracées ({audit?.total ?? 0})</h2>
          <div className="flex flex-wrap gap-2">
            <input
              value={q}
              onChange={(e) => { setQ(e.target.value); setPage(1); }}
              placeholder="Filtrer par cible, ID ou admin…"
              className="rounded-lg border border-line px-3 py-1.5 text-xs"
            />
            <select
              value={actionFilter}
              onChange={(e) => { setActionFilter(e.target.value); setPage(1); }}
              className="rounded-lg border border-line px-3 py-1.5 text-xs"
            >
              <option value="">Toutes actions</option>
              <option value="withdrawal.">Retraits</option>
              <option value="store.">Boutiques</option>
              <option value="subscription.">Abonnements</option>
              <option value="order.">Commandes</option>
              <option value="verification.">Vérifications KYC</option>
            </select>
          </div>
        </div>
        <div className="space-y-2">
          {audit?.items.map((log) => (
            <div key={log.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line px-3.5 py-2.5 text-xs">
              <div>
                <span className="font-semibold text-ink-950">{log.action}</span>
                {" · "}
                <span>{log.targetLabel ?? log.targetId ?? "—"}</span>
                <p className="text-ink-500">Admin : {log.adminName} ({log.adminId})</p>
              </div>
              <span className="text-ink-500">{new Date(log.createdAt).toLocaleString("fr-FR")}</span>
            </div>
          ))}
        </div>
        {audit && audit.totalPages > 1 && (
          <div className="flex items-center justify-end gap-2 text-xs">
            <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="rounded border border-line px-2.5 py-1 disabled:opacity-40">Précédent</button>
            <span>Page {audit.page} / {audit.totalPages}</span>
            <button type="button" disabled={page >= audit.totalPages} onClick={() => setPage((p) => p + 1)} className="rounded border border-line px-2.5 py-1 disabled:opacity-40">Suivant</button>
          </div>
        )}
      </section>

      <RecentActivity events={data.activity} />
    </div>
  );
}
