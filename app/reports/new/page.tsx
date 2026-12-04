"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";

type LocationMode = "address" | "coords";

const inputCls =
  "rounded-lg border border-gray-300 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent disabled:opacity-50";

export default function NewReportPage() {
  const router = useRouter();
  const [clientName, setClientName] = useState("");
  const [domain, setDomain] = useState("");
  const [keyword, setKeyword] = useState("");
  const [locationMode, setLocationMode] = useState<LocationMode>("address");
  const [location, setLocation] = useState("");
  const [lat, setLat] = useState("");
  const [lng, setLng] = useState("");
  const [branded, setBranded] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const keywordIsUrl = /^(https?:\/\/|www\.)|\.(com|net|org|co|us|biz)(\/|$)/i.test(keyword.trim());

  const canSubmit =
    !submitting &&
    !keywordIsUrl &&
    clientName.trim() &&
    domain.trim() &&
    keyword.trim() &&
    (locationMode === "address" ? location.trim() : lat.trim() && lng.trim());

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    setError(null);
    try {
      const body = {
        clientName: clientName.trim(),
        domain: domain.trim(),
        keyword: keyword.trim(),
        branded,
        ...(locationMode === "coords"
          ? { lat: parseFloat(lat), lng: parseFloat(lng) }
          : { location: location.trim() }),
      };
      const { id } = await api<{ id: string }>("/api/reports", {
        method: "POST",
        body: JSON.stringify(body),
      });
      router.push(`/reports/${id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
      setSubmitting(false);
    }
  }

  return (
    <main className="min-h-screen">
      <div className="max-w-3xl mx-auto px-4 py-10">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900">New Client Report</h1>
          <p className="text-gray-500 mt-1 text-sm">
            Runs Google Maps, Google Search and Brand Visibility for one client, saves the results,
            and builds a shareable report. Re-run it later to track ranking changes over time.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 flex flex-col gap-5"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium text-gray-700" htmlFor="clientName">Client business name</label>
              <input id="clientName" className={inputCls} placeholder="e.g. Spilsbury Mortuary"
                value={clientName} onChange={(e) => setClientName(e.target.value)} disabled={submitting} required />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium text-gray-700" htmlFor="domain">Client website domain</label>
              <input id="domain" className={inputCls} placeholder="e.g. spilsburymortuary.com"
                value={domain} onChange={(e) => setDomain(e.target.value)} disabled={submitting} required />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <label className="text-sm font-medium text-gray-700" htmlFor="keyword">Target keyword</label>
              <input id="keyword" className={inputCls} placeholder="e.g. funeral home"
                value={keyword} onChange={(e) => setKeyword(e.target.value)} disabled={submitting} required />
              {keywordIsUrl ? (
                <p className="text-xs text-red-600">
                  That looks like a website. Enter what customers search for, e.g. &quot;home care&quot;. The client&apos;s site goes in the domain field.
                </p>
              ) : (
                <p className="text-xs text-gray-400">What customers type into Google, not the business name.</p>
              )}
            </div>

            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <label className="text-sm font-medium text-gray-700">Location</label>
                <div className="flex rounded-lg border border-gray-200 overflow-hidden text-xs">
                  {(["address", "coords"] as LocationMode[]).map((m) => (
                    <button key={m} type="button" onClick={() => setLocationMode(m)}
                      className={`px-3 py-1 transition-colors ${
                        locationMode === m ? "bg-blue-600 text-white" : "bg-white text-gray-500 hover:bg-gray-50"
                      }`}>
                      {m === "address" ? "Address" : "Lat / Lng"}
                    </button>
                  ))}
                </div>
              </div>
              {locationMode === "address" ? (
                <input className={inputCls} placeholder="e.g. St George, UT 84790"
                  value={location} onChange={(e) => setLocation(e.target.value)} disabled={submitting} required />
              ) : (
                <div className="flex gap-2">
                  <input type="number" step="any" className={`w-1/2 ${inputCls}`} placeholder="Latitude"
                    value={lat} onChange={(e) => setLat(e.target.value)} disabled={submitting} required />
                  <input type="number" step="any" className={`w-1/2 ${inputCls}`} placeholder="Longitude"
                    value={lng} onChange={(e) => setLng(e.target.value)} disabled={submitting} required />
                </div>
              )}
            </div>
          </div>

          <label className="flex items-center gap-3 text-sm text-gray-700 cursor-pointer select-none w-fit">
            <input type="checkbox" checked={branded} onChange={(e) => setBranded(e.target.checked)}
              className="w-4 h-4 accent-blue-600" disabled={submitting} />
            Include agency branding on the report
            <span className="text-xs text-gray-400">(can be changed later)</span>
          </label>

          <div className="flex items-center gap-4">
            <button type="submit" disabled={!canSubmit}
              className="rounded-lg bg-blue-600 text-white px-6 py-2.5 text-sm font-semibold hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors">
              {submitting ? "Starting…" : "Generate Report"}
            </button>
            <span className="text-xs text-gray-400">
              Takes ~2 minutes · uses 3 SerpAPI searches
            </span>
          </div>

          {error && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">{error}</div>
          )}
        </form>
      </div>
    </main>
  );
}
