import type { Competitor } from "@/lib/places";
import type { BrandVisibilityResult } from "@/lib/brand-visibility-types";

export interface ReportSummary {
  id: string;
  clientName: string;
  domain: string;
  keyword: string;
  location: string;
  status: "running" | "complete";
  createdAt: string;
  mapsRank: number | null;
  mapsTotal: number | null;
  searchRank: number | null;
  searchTotal: number | null;
  organicPosition: number | null;
  rating: number | null;
  reviewCount: number | null;
  hasErrors: boolean;
}

export interface Report {
  id: string;
  clientName: string;
  domain: string;
  keyword: string;
  location: string;
  lat: number | null;
  lng: number | null;
  branded: boolean;
  status: "running" | "complete";
  createdAt: string;
  completedAt: string | null;
  maps: Competitor[] | null;
  search: Competitor[] | null;
  brand: BrandVisibilityResult | null;
  errors: { maps: string | null; search: string | null; brand: string | null };
  mapsRank: number | null;
  searchRank: number | null;
  clientGbp: { url: string; name: string; rating: number | null; reviewCount: number | null } | null;
  summary: ReportSummary;
  previous: ReportSummary | null;
}

export interface ClientSummary {
  domain: string;
  clientName: string;
  reportCount: number;
  lastRun: string;
}
