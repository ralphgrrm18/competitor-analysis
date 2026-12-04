"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import type { ClientSummary, ReportSummary } from "@/lib/report-types";

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

/** Rank movement vs. the previous run (lower rank is better). */
function Move({ cur, prev }: { cur: number | null; prev: number | null | undefined }) {
  if (prev === undefined) return null;
  if (cur === prev) return null;
  if (cur === null) return <span className="ml-1 text-xs text-red-500">▼ out</span>;
  if (prev === null) return <span className="ml-1 text-xs text-green-600">▲ new</span>;
  const d = prev - cur;
  return d > 0
    ? <span className="ml-1 text-xs text-green-600">▲{d}</span>
    : <span className="ml-1 text-xs text-red-500">▼{-d}</span>;
}

function rank(r: number | null, total: number | null) {
  if (total === null) return <span className="text-gray-300">—</span>;
  return r !== null ? <span className="font-semibold text-gray-900">#{r}</span> : <span className="text-gray-400">not in top {total}</span>;
}

export default function ReportsHistoryPage() {
  const [clients, setClients] = useState<ClientSummary[] | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [reports, setReports] = useState<ReportSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const select = useCallback((domain: string) => {
    setSelected(domain);
    setReports(null);
    window.history.replaceState(null, "", `/reports?domain=${encodeURIComponent(domain)}`);
    api<{ reports: ReportSummary[] }>(`/api/reports?domain=${encodeURIComponent(domain)}`)
      .then(({ reports }) => setReports(reports))
      .catch((err) => setError(err.message));
  }, []);

  useEffect(() => {
    const d = new URLSearchParams(window.location.search).get("domain");
    api<{ clients: ClientSummary[] }>("/api/clients")
      .then(({ clients }) => {
        setClients(clients);
        const initial = clients.find((c) => c.domain === d)?.domain ?? clients[0]?.domain;
        if (initial) select(initial);
      })
      .catch((err) => setError(err.message));
  }, [select]);

  async function remove(id: string) {
    if (!confirm("Delete this saved report? This can't be undone.")) return;
    try {
      await api(`/api/reports/${id}`, { method: "DELETE" });
      setReports((rs) => rs?.filter((r) => r.id !== id) ?? null);
    } catch (err) {
      alert(err instanceof Error ? err.message : "Delete failed");
    }
  }

  // Group runs by keyword + location so movement compares like with like
  const groups = new Map<string, ReportSummary[]>();
  for (const r of reports ?? []) {
    const key = `${r.keyword.toLowerCase()}|${r.location.toLowerCase()}`;
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }

  const selectedClient = clients?.find((c) => c.domain === selected);

  return (
    <main className="min-h-screen">
      <div className="max-w-6xl mx-auto px-4 py-10">
        <div className="mb-8 flex items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Report History</h1>
            <p className="text-gray-500 mt-1 text-sm">Every saved client report. Re-run a report to track how rankings move over time.</p>
          </div>
          <Link href="/reports/new"
            className="rounded-lg bg-blue-600 text-white px-4 py-2.5 text-sm font-semibold hover:bg-blue-700 shrink-0">
            + New Client Report
          </Link>
        </div>

        {error && <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700 mb-6">{error}</div>}

        {clients === null && !error && <p className="text-sm text-gray-500">Loading…</p>}

        {clients?.length === 0 && (
          <div className="text-center py-16 text-gray-500 text-sm bg-white rounded-2xl border border-gray-200">
            No saved reports yet. <Link href="/reports/new" className="text-blue-600 underline">Create the first one</Link>.
          </div>
        )}

        {clients && clients.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-[240px_1fr] gap-6">
            {/* Client list */}
            <aside className="bg-white rounded-2xl border border-gray-200 shadow-sm p-2 h-fit">
              {clients.map((c) => (
                <button key={c.domain} onClick={() => select(c.domain)}
                  className={`w-full text-left rounded-lg px-3 py-2.5 transition-colors ${
                    selected === c.domain ? "bg-blue-50 text-blue-800" : "hover:bg-gray-50 text-gray-700"
                  }`}>
                  <p className="text-sm font-medium truncate">{c.clientName}</p>
                  <p className="text-xs text-gray-500 truncate">{c.domain} · {c.reportCount} run{c.reportCount === 1 ? "" : "s"}</p>
                </button>
              ))}
            </aside>

            {/* Runs */}
            <section className="flex flex-col gap-6">
              {reports === null && <p className="text-sm text-gray-500">Loading runs…</p>}
              {[...groups.values()].map((runs) => {
                const first = runs[0];
                return (
                  <div key={`${first.keyword}|${first.location}`} className="bg-white rounded-2xl border border-gray-200 shadow-sm p-5">
                    <h2 className="text-sm font-semibold text-gray-900">
                      &quot;{first.keyword}&quot; <span className="text-gray-500 font-normal">near {first.location}</span>
                    </h2>
                    <div className="overflow-x-auto mt-3">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="text-left text-xs text-gray-500 border-b border-gray-200">
                            <th className="py-2 pr-3 font-medium">Date</th>
                            <th className="py-2 pr-3 font-medium">Maps rank</th>
                            <th className="py-2 pr-3 font-medium">Search rank</th>
                            <th className="py-2 pr-3 font-medium">Reviews</th>
                            <th className="py-2 pr-3 font-medium">Brand position</th>
                            <th className="py-2 font-medium" />
                          </tr>
                        </thead>
                        <tbody>
                          {runs.map((r, i) => {
                            const older = runs[i + 1]; // runs are newest first
                            return (
                              <tr key={r.id} className="border-b border-gray-100 last:border-0">
                                <td className="py-2 pr-3 text-gray-700 whitespace-nowrap">
                                  {fmtDate(r.createdAt)}
                                  {r.status === "running" && <span className="ml-2 text-xs text-blue-600">running…</span>}
                                  {r.hasErrors && r.status === "complete" && <span className="ml-2 text-xs text-amber-600" title="Some sections failed">partial</span>}
                                </td>
                                <td className="py-2 pr-3">
                                  {rank(r.mapsRank, r.mapsTotal)}
                                  {older && r.mapsTotal !== null && older.mapsTotal !== null && <Move cur={r.mapsRank} prev={older.mapsRank} />}
                                </td>
                                <td className="py-2 pr-3">
                                  {rank(r.searchRank, r.searchTotal)}
                                  {older && r.searchTotal !== null && older.searchTotal !== null && <Move cur={r.searchRank} prev={older.searchRank} />}
                                </td>
                                <td className="py-2 pr-3 text-gray-700">
                                  {r.reviewCount !== null ? `${r.reviewCount.toLocaleString()}${r.rating !== null ? ` (★${r.rating.toFixed(1)})` : ""}` : "—"}
                                </td>
                                <td className="py-2 pr-3 text-gray-700">{r.organicPosition !== null ? `#${r.organicPosition}` : "—"}</td>
                                <td className="py-2 text-right whitespace-nowrap">
                                  <Link href={`/reports/${r.id}`} className="text-xs text-blue-600 hover:underline mr-3">Open</Link>
                                  <button onClick={() => remove(r.id)} className="text-xs text-gray-400 hover:text-red-600">Delete</button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })}
              {selectedClient && reports?.length === 0 && (
                <p className="text-sm text-gray-500">No runs for {selectedClient.clientName}.</p>
              )}
            </section>
          </div>
        )}
      </div>
    </main>
  );
}
