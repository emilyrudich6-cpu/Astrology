"use client";
// "Compare my chart with someone": hands this free chart to the Synastry form as the first person.
// The chart goes into this tab's sessionStorage, never into the link, so no birth details land in a URL or share.
import { CHART_HANDOFF_KEY } from "./FirstConnection";

export default function CompareMyChart({ token, label = "Compare my chart with someone ♡" }: { token: string; label?: string }) {
  return (
    <a className="btn primary block" href="/synastry?from=chart#first"
      onClick={() => { try { sessionStorage.setItem(CHART_HANDOFF_KEY, token); } catch { /* storage blocked: the form just starts empty */ } }}>
      {label}
    </a>
  );
}
