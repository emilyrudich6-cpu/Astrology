"use client";
// Remembers this device's timezone in a cookie, so server pages (Today) can use the viewer's own local date.
import { useEffect } from "react";

export default function TzCookie() {
  useEffect(() => {
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (tz && !document.cookie.split("; ").includes(`vp_tz=${encodeURIComponent(tz)}`))
        document.cookie = `vp_tz=${encodeURIComponent(tz)}; path=/; max-age=31536000; samesite=lax`;
    } catch { /* no Intl: the server falls back to the profile or location timezone */ }
  }, []);
  return null;
}
