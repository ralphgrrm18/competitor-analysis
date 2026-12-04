"use client";

import { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { AGENCY } from "@/lib/branding";
import type { Report, ReportSummary } from "@/lib/report-types";
import type { Competitor } from "@/lib/places";
import type { BrandVisibilityResult } from "@/lib/brand-visibility-types";

const POLL_MS = 4000;

// ─── Small helpers ───────────────────────────────────────────────────────────

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

function hostname(url: string) {
  try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return url; }
}

function Spinner({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={`animate-spin text-blue-500 ${className}`} fill="none" viewBox="0 0 24 24">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
    </svg>
  );
}

/** Change in a rank (lower is better). Positive → improved. */
function RankDelta({ current, previous }: { current: number | null; previous: number | null | undefined }) {
  if (previous === undefined) return null;
  if (current === null && previous === null) return null;
  if (current !== null && previous === null) return <span className="text-xs font-medium text-green-600">▲ new entry</span>;
  if (current === null && previous !== null) return <span className="text-xs font-medium text-red-500">▼ dropped out (was #{previous})</span>;
  const diff = previous! - current!;
  if (diff === 0) return <span className="text-xs text-gray-400">no change</span>;
  return diff > 0
    ? <span className="text-xs font-medium text-green-600">▲ {diff} (was #{previous})</span>
    : <span className="text-xs font-medium text-red-500">▼ {-diff} (was #{previous})</span>;
}

function CountDelta({ current, previous }: { current: number | null; previous: number | null | undefined }) {
  if (previous === undefined || previous === null || current === null) return null;
  const diff = current - previous;
  if (diff === 0) return <span className="text-xs text-gray-400">no change</span>;
  return diff > 0
    ? <span className="text-xs font-medium text-green-600">+{diff.toLocaleString()} since last report</span>
    : <span className="text-xs font-medium text-red-500">{diff.toLocaleString()} since last report</span>;
}

function Section({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <section className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 print:shadow-none print:rounded-lg break-inside-avoid-page">
      <h2 className="text-base font-semibold text-gray-900">{title}</h2>
      {subtitle && <p className="text-xs text-gray-500 mt-0.5">{subtitle}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function PartStatus({ loading, error, children }: { loading: boolean; error: string | null; children: React.ReactNode }) {
  if (loading) {
    return (
      <div className="flex items-center gap-2 text-sm text-gray-500 py-6 justify-center">
        <Spinner /> Collecting data…
      </div>
    );
  }
  if (error) {
    return <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-700">Couldn&apos;t collect this section: {error}</div>;
  }
  return <>{children}</>;
}

// ─── KPI tiles ───────────────────────────────────────────────────────────────

function Kpi({ label, value, sub, delta }: { label: string; value: React.ReactNode; sub?: React.ReactNode; delta?: React.ReactNode }) {
  return (
    <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-4 print:shadow-none flex flex-col gap-1">
      <p className="text-xs font-medium text-gray-500 uppercase tracking-wide">{label}</p>
      <p className="text-2xl font-bold text-gray-900">{value}</p>
      {sub && <p className="text-xs text-gray-500">{sub}</p>}
      {delta}
    </div>
  );
}

function rankLabel(rank: number | null, total: number | null, loading: boolean) {
  if (loading) return <Spinner className="w-5 h-5" />;
  if (total === null) return "—";
  return rank !== null ? `#${rank}` : <span className="text-gray-400 text-lg">Not in top {total}</span>;
}

// ─── Competitor table ────────────────────────────────────────────────────────

function CompetitorTable({ list, clientRank, limit = 10 }: { list: Competitor[]; clientRank: number | null; limit?: number }) {
  if (list.length === 0) return <p className="text-sm text-gray-400">No businesses found for this search.</p>;

  const top = list.slice(0, limit);
  const clientBelow = clientRank !== null && clientRank > limit ? list.find((c) => c.rank === clientRank) : null;
  const rows = clientBelow ? [...top, clientBelow] : top;

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-xs text-gray-500 border-b border-gray-200">
            <th className="py-2 pr-3 font-medium w-10">#</th>
            <th className="py-2 pr-3 font-medium">Business</th>
            <th className="py-2 pr-3 font-medium w-20">Rating</th>
            <th className="py-2 pr-3 font-medium w-24 text-right">Reviews</th>
            <th className="py-2 font-medium hidden sm:table-cell print:table-cell">Category</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((c, i) => {
            const isClient = c.rank === clientRank;
            return (
              <tr key={c.rank}
                className={`border-b border-gray-100 last:border-0 ${isClient ? "bg-blue-50 font-semibold" : ""} ${clientBelow && i === top.length ? "border-t-2 border-t-dashed border-gray-300" : ""}`}>
                <td className="py-2 pr-3 text-gray-500">{c.rank}</td>
                <td className="py-2 pr-3 text-gray-900">
                  {c.name}
                  {isClient && <span className="ml-2 text-[10px] font-semibold bg-blue-600 text-white rounded px-1.5 py-0.5 align-middle">YOU</span>}
                </td>
                <td className="py-2 pr-3 text-gray-700">{c.rating !== null ? `★ ${c.rating.toFixed(1)}` : "—"}</td>
                <td className="py-2 pr-3 text-gray-700 text-right">{c.reviewCount !== null ? c.reviewCount.toLocaleString() : "—"}</td>
                <td className="py-2 text-gray-500 text-xs hidden sm:table-cell print:table-cell">{c.category?.replace(/_/g, " ")}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {clientRank === null && (
        <p className="text-xs text-gray-500 mt-3">
          The client didn&apos;t appear in these {list.length} results.
        </p>
      )}
    </div>
  );
}

// ─── Competitive gap ─────────────────────────────────────────────────────────

function CompetitiveGap({ list, clientRank, clientName, fallback }: {
  list: Competitor[];
  clientRank: number | null;
  clientName: string;
  /** Client's own review data when they aren't in the list (from their Google profile) */
  fallback: { rating: number | null; reviewCount: number | null } | null;
}) {
  const leaders = list.filter((c) => c.rank !== clientRank).slice(0, 3);
  if (leaders.length === 0) return null;
  const client = (clientRank !== null ? list.find((c) => c.rank === clientRank) : null) ?? fallback;

  const rated = leaders.filter((c) => c.rating !== null);
  const avgRating = rated.length ? rated.reduce((s, c) => s + c.rating!, 0) / rated.length : null;
  const counted = leaders.filter((c) => c.reviewCount !== null);
  const avgReviews = counted.length ? Math.round(counted.reduce((s, c) => s + c.reviewCount!, 0) / counted.length) : null;

  const reviewGap = client?.reviewCount != null && avgReviews !== null ? avgReviews - client.reviewCount : null;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
      <div className="rounded-xl border border-gray-200 p-4">
        <p className="text-xs text-gray-500 uppercase tracking-wide font-medium">Top 3 competitors (avg)</p>
        <p className="mt-1 text-gray-900"><span className="text-xl font-bold">{avgRating !== null ? `★ ${avgRating.toFixed(1)}` : "—"}</span></p>
        <p className="text-gray-600">{avgReviews !== null ? `${avgReviews.toLocaleString()} reviews` : "—"}</p>
      </div>
      <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-4">
        <p className="text-xs text-blue-700 uppercase tracking-wide font-medium">{clientName}</p>
        {client ? (
          <>
            <p className="mt-1 text-gray-900">
              <span className="text-xl font-bold">
                {client.rating !== null ? `★ ${client.rating.toFixed(1)}` : client.reviewCount === 0 ? "No rating" : "—"}
              </span>
            </p>
            <p className="text-gray-600">{client.reviewCount !== null ? `${client.reviewCount.toLocaleString()} reviews` : "—"}</p>
            {clientRank === null && <p className="text-xs text-gray-500 mt-1">Not in the top {list.length} Google Maps results</p>}
          </>
        ) : (
          <p className="mt-1 text-gray-500">Not found in the Google Maps results</p>
        )}
      </div>
      {client?.reviewCount === 0 ? (
        <p className="sm:col-span-2 text-gray-700">
          {clientName} has <strong>no Google reviews yet</strong>, while the top competitors average{" "}
          <strong>{avgReviews?.toLocaleString() ?? "several"} reviews</strong>. Getting reviews is the single
          biggest opportunity to start ranking in Google Maps.
        </p>
      ) : reviewGap !== null && reviewGap > 0 && (
        <p className="sm:col-span-2 text-gray-700">
          The top competitors average <strong>{reviewGap.toLocaleString()} more reviews</strong> than {clientName}.
          Review volume is one of the strongest local ranking signals.
        </p>
      )}
    </div>
  );
}

// ─── Brand visibility ────────────────────────────────────────────────────────

function BrandSection({ brand }: { brand: BrandVisibilityResult }) {
  return (
    <div className="flex flex-col gap-6">
      <div>
        <p className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">Search features for a branded search</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-2">
          {brand.serpFeatures.map((f) => (
            <div key={f.type}
              className={`flex items-center gap-2 rounded-lg px-3 py-2 border text-sm ${
                f.present ? "bg-green-50 border-green-200 text-green-800" : "bg-gray-50 border-gray-200 text-gray-400"
              }`}>
              <span className={`w-2 h-2 rounded-full shrink-0 ${f.present ? "bg-green-500" : "bg-gray-300"}`} />
              <span className="font-medium">{f.label}</span>
              <span className="ml-auto text-xs">{f.present ? "✓" : "missing"}</span>
            </div>
          ))}
        </div>
      </div>

      <div>
        <p className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">
          Top results when someone searches &quot;{brand.brandName}&quot;
        </p>
        {brand.organicResults.length === 0 ? (
          <p className="text-sm text-gray-400">No organic results found.</p>
        ) : (
          <ol className="flex flex-col">
            {brand.organicResults.slice(0, 10).map((r) => (
              <li key={r.position} className={`flex gap-3 py-2 border-b border-gray-100 last:border-0 text-sm ${r.isBrandDomain ? "bg-blue-50/60 -mx-2 px-2 rounded" : ""}`}>
                <span className="w-5 text-gray-400 shrink-0">{r.position}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-gray-900 truncate">{r.title}</p>
                  <p className="text-xs text-green-700 truncate">{hostname(r.url)}</p>
                </div>
                {r.isBrandDomain && <span className="text-[10px] self-start font-semibold bg-blue-100 text-blue-700 rounded px-1.5 py-0.5">Your site</span>}
              </li>
            ))}
          </ol>
        )}
      </div>

      <div>
        <p className="text-xs font-medium text-gray-500 uppercase tracking-wide mb-2">News mentions ({brand.newsMentions.length})</p>
        {brand.newsMentions.length === 0 ? (
          <p className="text-sm text-gray-500">No recent news coverage found. Local PR and press mentions can strengthen brand authority.</p>
        ) : (
          <ul className="flex flex-col">
            {brand.newsMentions.slice(0, 5).map((m, i) => (
              <li key={i} className="py-2 border-b border-gray-100 last:border-0 text-sm">
                <a href={m.url} target="_blank" rel="noopener noreferrer" className="text-gray-900 hover:text-blue-700 hover:underline">{m.title}</a>
                <p className="text-xs text-gray-500">{[m.source, m.date].filter(Boolean).join(" · ")}</p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

// ─── Page ────────────────────────────────────────────────────────────────────

export default function ReportPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { id } = use(params);
  const clientView = use(searchParams).view === "client";
  const router = useRouter();
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await api<Report>(`/api/reports/${id}`);
      setReport(data);
      setError(null);
      return data;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load report");
      return null;
    }
  }, [id]);

  // Initial load + poll while the run is in progress
  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    async function tick() {
      const data = await load();
      if (!cancelled && (!data || data.status === "running")) timer = setTimeout(tick, POLL_MS);
    }
    tick();
    return () => { cancelled = true; clearTimeout(timer); };
  }, [load]);

  useEffect(() => {
    if (report) document.title = `${report.clientName} — Local Visibility Report`;
  }, [report]);

  async function toggleBranding() {
    if (!report) return;
    const branded = !report.branded;
    setReport({ ...report, branded });
    try {
      await api(`/api/reports/${id}`, { method: "PATCH", body: JSON.stringify({ branded }) });
    } catch {
      setReport((r) => (r ? { ...r, branded: !branded } : r));
    }
  }

  async function copyClientLink() {
    await navigator.clipboard.writeText(`${window.location.origin}/reports/${id}?view=client`);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function rerun() {
    if (!report) return;
    setBusy(true);
    try {
      const body = {
        clientName: report.clientName,
        domain: report.domain,
        keyword: report.keyword,
        branded: report.branded,
        ...(report.lat !== null && report.lng !== null
          ? { lat: report.lat, lng: report.lng }
          : { location: report.location }),
      };
      const { id: newId } = await api<{ id: string }>("/api/reports", { method: "POST", body: JSON.stringify(body) });
      router.push(`/reports/${newId}`);
    } catch (err) {
      alert(err instanceof Error ? err.message : "Couldn't start a new run");
      setBusy(false);
    }
  }

  if (!report) {
    return (
      <main className="min-h-screen flex items-center justify-center">
        {error ? (
          <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">{error}</div>
        ) : (
          <div className="flex items-center gap-2 text-gray-500 text-sm"><Spinner /> Loading report…</div>
        )}
      </main>
    );
  }

  const running = report.status === "running";
  const loading = {
    maps: running && !report.maps && !report.errors.maps,
    search: running && !report.search && !report.errors.search,
    brand: running && !report.brand && !report.errors.brand,
  };
  const s = report.summary;
  const prev: ReportSummary | null = report.previous;
  const local = report.brand?.localPresence ?? null;
  const featuresOwned = report.brand ? report.brand.serpFeatures.filter((f) => f.present).length : null;

  return (
    <main className="min-h-screen bg-gray-50 print:bg-white">
      {/* Toolbar — agency only, never printed */}
      {!clientView && (
        <div className="print:hidden border-b border-gray-200 bg-white sticky top-0 z-10">
          <div className="max-w-5xl mx-auto px-4 py-3 flex flex-wrap items-center gap-2">
            <Link href={`/reports?domain=${encodeURIComponent(report.domain)}`} className="text-sm text-gray-600 hover:text-gray-900 mr-auto">
              ← History
            </Link>
            <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer select-none mr-2">
              <input type="checkbox" checked={report.branded} onChange={toggleBranding} className="w-4 h-4 accent-blue-600" />
              Agency branding
            </label>
            <button onClick={copyClientLink}
              className="text-sm border border-gray-300 rounded-lg px-3 py-1.5 hover:bg-gray-50">
              {copied ? "Link copied ✓" : "Copy client link"}
            </button>
            <button onClick={() => window.print()} disabled={running}
              className="text-sm border border-gray-300 rounded-lg px-3 py-1.5 hover:bg-gray-50 disabled:opacity-50">
              Download PDF
            </button>
            <button onClick={rerun} disabled={running || busy}
              className="text-sm bg-blue-600 text-white rounded-lg px-3 py-1.5 font-medium hover:bg-blue-700 disabled:opacity-50">
              {busy ? "Starting…" : "Re-run now"}
            </button>
          </div>
        </div>
      )}
      {clientView && !running && (
        <div className="print:hidden max-w-5xl mx-auto px-4 pt-6 flex justify-end">
          <button onClick={() => window.print()} className="text-sm border border-gray-300 bg-white rounded-lg px-3 py-1.5 hover:bg-gray-50">
            Download PDF
          </button>
        </div>
      )}

      <div className="max-w-5xl mx-auto px-4 py-8 print:py-0 print:px-0 flex flex-col gap-6">
        {/* Header */}
        <header
          className="rounded-2xl p-8 print:rounded-lg"
          style={
            report.branded
              ? { background: AGENCY.headerBg, color: AGENCY.headerText, border: `1px solid ${AGENCY.headerBorder}` }
              : { background: "#1f2937", color: "#ffffff" }
          }
        >
          {report.branded && (
            <div className="flex items-center gap-3 mb-6">
              {AGENCY.logoSrc ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={AGENCY.logoSrc} alt={AGENCY.name} className="h-14 w-auto" />
              ) : (
                <span className="text-sm font-bold tracking-wide uppercase">{AGENCY.name}</span>
              )}
            </div>
          )}
          <p className="text-sm uppercase tracking-widest opacity-75">Local Visibility Report</p>
          <h1 className="text-3xl font-bold mt-1">{report.clientName}</h1>
          <p className="mt-3 text-sm opacity-90">
            Keyword <strong>&quot;{report.keyword}&quot;</strong> · {report.location} · {fmtDate(report.createdAt)}
          </p>
          {prev && <p className="mt-1 text-xs opacity-75">Compared with the previous report from {fmtDate(prev.createdAt)}</p>}
        </header>

        {running && (
          <div className="print:hidden rounded-2xl border border-blue-200 bg-blue-50 px-5 py-4 text-sm text-blue-800 flex items-center gap-3">
            <Spinner />
            <span>
              Building this report. Google Search and Brand Visibility take a few seconds, Google Maps about 2 minutes.
              You can leave this page; the run is saved automatically.
            </span>
          </div>
        )}

        {/* KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 print:grid-cols-4 gap-4">
          <Kpi label="Google Maps rank" value={rankLabel(s.mapsRank, s.mapsTotal, loading.maps)}
            sub={s.mapsTotal !== null ? `out of ${s.mapsTotal} results` : undefined}
            delta={prev && s.mapsTotal !== null ? <RankDelta current={s.mapsRank} previous={prev.mapsTotal !== null ? prev.mapsRank : undefined} /> : null} />
          <Kpi label="Google Search local rank" value={rankLabel(s.searchRank, s.searchTotal, loading.search)}
            sub={s.searchTotal !== null ? `out of ${s.searchTotal} results` : undefined}
            delta={prev && s.searchTotal !== null ? <RankDelta current={s.searchRank} previous={prev.searchTotal !== null ? prev.searchRank : undefined} /> : null} />
          <Kpi label="Google reviews"
            value={
              s.rating !== null ? `★ ${s.rating.toFixed(1)}`
              : s.reviewCount === 0 ? <span className="text-red-600 text-xl">No reviews yet</span>
              : running ? <Spinner className="w-5 h-5" />
              : "—"
            }
            sub={
              s.reviewCount === 0 ? "Google profile has 0 reviews"
              : s.reviewCount !== null ? `${s.reviewCount.toLocaleString()} reviews`
              : !running ? "Couldn't read review data" : undefined
            }
            delta={prev ? <CountDelta current={s.reviewCount} previous={prev.reviewCount} /> : null} />
          <Kpi label="Brand search features"
            value={featuresOwned !== null ? <>{featuresOwned}<span className="text-gray-400 text-lg">/{report.brand!.serpFeatures.length}</span></> : loading.brand ? <Spinner className="w-5 h-5" /> : "—"}
            sub={s.organicPosition !== null ? `Website ranks #${s.organicPosition} for brand name` : report.brand ? "Website not in top results for brand name" : undefined} />
        </div>

        <Section title="Google Maps rankings"
          subtitle={`What people see when searching "${report.keyword}" in Google Maps near ${report.location}`}>
          <PartStatus loading={loading.maps} error={report.errors.maps}>
            {report.maps && <CompetitorTable list={report.maps} clientRank={report.mapsRank} />}
          </PartStatus>
        </Section>

        {report.maps && report.maps.length > 0 && (
          <Section title="How you compare to the top competitors" subtitle="Based on Google Maps results">
            <CompetitiveGap list={report.maps} clientRank={report.mapsRank} clientName={report.clientName}
              fallback={s.rating !== null || s.reviewCount !== null ? { rating: s.rating, reviewCount: s.reviewCount } : null} />
          </Section>
        )}

        <Section title="Google Search local results"
          subtitle={`What people see when they Google "${report.keyword}" and open the local results`}>
          <PartStatus loading={loading.search} error={report.errors.search}>
            {report.search && <CompetitorTable list={report.search} clientRank={report.searchRank} />}
          </PartStatus>
        </Section>

        <Section title="Brand visibility" subtitle={`What people see when they search for "${report.clientName}" by name`}>
          <PartStatus loading={loading.brand} error={report.errors.brand}>
            {report.brand && <BrandSection brand={report.brand} />}
          </PartStatus>
          {local && local.position !== null && (
            <p className="text-xs text-gray-500 mt-4">Shown in the Google local pack at position #{local.position}.</p>
          )}
        </Section>

        <footer className="text-center text-xs text-gray-400 py-4">
          {report.branded ? (
            <>Prepared by <span className="font-semibold text-gray-600">{AGENCY.name}</span> · {AGENCY.website} · {fmtDate(report.createdAt)}</>
          ) : (
            <>Report generated {fmtDate(report.createdAt)}</>
          )}
          <p className="mt-1">Rankings vary by searcher location, device and time. Data collected from Google Maps and Google Search on the date shown.</p>
        </footer>
      </div>
    </main>
  );
}
