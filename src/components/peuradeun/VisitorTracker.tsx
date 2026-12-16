"use client";

import { useEffect } from "react";

export function VisitorTracker() {
  useEffect(() => {
    const key = "jip_visit_recorded";
    if (typeof window !== "undefined" && !sessionStorage.getItem(key)) {
      sessionStorage.setItem(key, "1");
      fetch("/api/visitor", { method: "POST", cache: "no-store" }).catch(() => {});
    }
  }, []);

  return null;
}
