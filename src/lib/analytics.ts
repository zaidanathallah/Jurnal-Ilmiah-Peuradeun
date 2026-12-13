"use client";

declare global {
  interface Window {
    dataLayer?: Array<Record<string, unknown>>;
    gtag?: (...args: unknown[]) => void;
  }
}

export type AcademicAnalyticsEvent =
  | "view_article_abstract"
  | "view_full_pdf"
  | "download_full_pdf"
  | "export_citation";

export function trackGaEvent(
  eventName: AcademicAnalyticsEvent,
  params: Record<string, string | number | boolean | undefined> = {}
) {
  if (typeof window === "undefined") return;
  try {
    if (typeof window.gtag === "function") {
      window.gtag("event", eventName, params);
    }
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({
      event: eventName,
      ...params,
    });
  } catch {
    // Non-fatal analytics hook
  }
}
