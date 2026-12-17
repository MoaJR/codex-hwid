import React from "react";
import type { TreatmentTopic } from "@/content/treatments";

export type SiteIconName =
  | "arrow-right"
  | "arrow-left"
  | "calendar"
  | "portal"
  | "listening"
  | "compass"
  | "continuity"
  | "calm"
  | "sunrise"
  | "focus"
  | "balance"
  | "video"
  | "home-quiet"
  | "stethoscope"
  | "book"
  | "clock"
  | "search"
  | "shield-check"
  | "phone-alert"
  | "check-circle"
  | "spark"
  | "user-plus"
  | "info";

export function iconForTreatmentSlug(slug: TreatmentTopic["slug"]): SiteIconName {
  switch (slug) {
    case "ansiedade":
      return "calm";
    case "depressao":
      return "sunrise";
    case "tdah-adultos":
      return "focus";
    case "transtorno-bipolar":
      return "balance";
  }
}

export function SiteIcon({
  name,
  className = "site-icon",
}: {
  name: SiteIconName;
  className?: "site-icon" | "site-icon-sm" | "site-icon-lg" | "inline-action-arrow";
}) {
  const shared = {
    className,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.7,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true as const,
    focusable: "false" as const,
  };

  switch (name) {
    case "arrow-right":
      return (
        <svg {...shared}>
          <path d="M5 12h14" />
          <path d="m13 6 6 6-6 6" />
        </svg>
      );
    case "arrow-left":
      return (
        <svg {...shared}>
          <path d="M19 12H5" />
          <path d="m11 18-6-6 6-6" />
        </svg>
      );
    case "calendar":
      return (
        <svg {...shared}>
          <rect x="3.5" y="4.5" width="17" height="16" rx="2.5" fill="currentColor" fillOpacity="0.08" />
          <path d="M8 2.75v3.5M16 2.75v3.5M3.5 9.5h17" />
          <circle cx="8.5" cy="14" r="1" fill="currentColor" stroke="none" />
          <circle cx="12" cy="14" r="1" fill="currentColor" stroke="none" />
          <circle cx="15.5" cy="14" r="1" fill="currentColor" stroke="none" />
        </svg>
      );
    case "portal":
      return (
        <svg {...shared}>
          <rect x="4.5" y="10.5" width="15" height="10" rx="2.5" fill="currentColor" fillOpacity="0.08" />
          <path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" />
          <circle cx="12" cy="15.5" r="1.25" fill="currentColor" stroke="none" />
        </svg>
      );
    case "listening":
      return (
        <svg {...shared}>
          <path
            d="M4.5 11.5a6.5 6.5 0 0 1 6.5-6.5h2a6.5 6.5 0 0 1 6.5 6.5v.5a5.5 5.5 0 0 1-5.5 5.5H9l-4.2 2.5.7-3.4A6.4 6.4 0 0 1 4.5 12v-.5Z"
            fill="currentColor"
            fillOpacity="0.09"
          />
          <path d="M9 10.75h6M9 13.75h3.75" />
        </svg>
      );
    case "compass":
      return (
        <svg {...shared}>
          <circle cx="12" cy="12" r="8.75" fill="currentColor" fillOpacity="0.08" />
          <polygon
            points="15.75 8.25 13.6 13.6 8.25 15.75 10.4 10.4 15.75 8.25"
            fill="currentColor"
            fillOpacity="0.16"
          />
          <circle cx="12" cy="12" r="1" fill="currentColor" stroke="none" />
        </svg>
      );
    case "continuity":
      return (
        <svg {...shared}>
          <path
            d="M12 20.25s-6.75-4.1-8.4-8.35A4.95 4.95 0 0 1 12 6.8a4.95 4.95 0 0 1 8.4 5.1c-1.65 4.25-8.4 8.35-8.4 8.35Z"
            fill="currentColor"
            fillOpacity="0.09"
          />
          <path d="M7.5 12.25h2.2l1.4-2.4 2 4.3 1.3-1.9h2.1" />
        </svg>
      );
    case "calm":
      return (
        <svg {...shared}>
          <circle cx="12" cy="12" r="8.5" fill="currentColor" fillOpacity="0.07" stroke="none" />
          <path d="M4 9.5c2.2-1.6 4.6-1.6 6.8 0s4.6 1.6 6.8 0a2.2 2.2 0 1 0-1.9-3.8" />
          <path d="M3.5 13.5c2.4-1.5 5-1.5 7.4 0s5 1.5 7.6 0" />
          <path d="M5.5 17.25c1.9-1.1 4-1.1 6 0s4.1 1.1 6 0" />
        </svg>
      );
    case "sunrise":
      return (
        <svg {...shared}>
          <path d="M6.5 16a5.5 5.5 0 0 1 11 0" fill="currentColor" fillOpacity="0.14" />
          <path d="M3.5 16h17M6.5 19.25h11" />
          <path d="M12 5.25v2.25M6.3 7.8l1.6 1.6M17.7 7.8l-1.6 1.6" />
        </svg>
      );
    case "focus":
      return (
        <svg {...shared}>
          <circle cx="12" cy="12" r="8.25" fill="currentColor" fillOpacity="0.07" />
          <circle cx="12" cy="12" r="4.25" />
          <circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" />
          <path d="M12 2.75v2M12 19.25v2M2.75 12h2M19.25 12h2" />
        </svg>
      );
    case "balance":
      return (
        <svg {...shared}>
          <rect x="3.5" y="4.5" width="17" height="15" rx="3" fill="currentColor" fillOpacity="0.07" stroke="none" />
          <path d="M3.5 12h17" strokeOpacity="0.45" />
          <path d="M4 12c1.8-4.2 3.8-4.2 5.5 0s3.7 4.2 5.5 0 3.5-3.4 5-1.2" />
          <circle cx="9.5" cy="12" r="1.3" fill="currentColor" stroke="none" />
          <circle cx="15" cy="12" r="1.3" fill="currentColor" stroke="none" />
        </svg>
      );
    case "video":
      return (
        <svg {...shared}>
          <rect x="3.25" y="6" width="12.5" height="12" rx="2.5" fill="currentColor" fillOpacity="0.09" />
          <path d="m15.75 10.25 4.75-2.6v8.7l-4.75-2.6" />
          <circle cx="7.25" cy="9.75" r="1" fill="currentColor" stroke="none" />
        </svg>
      );
    case "home-quiet":
      return (
        <svg {...shared}>
          <path
            d="M4.5 10.5 12 4.25l7.5 6.25V19a1.5 1.5 0 0 1-1.5 1.5H6A1.5 1.5 0 0 1 4.5 19v-8.5Z"
            fill="currentColor"
            fillOpacity="0.08"
          />
          <path d="M9.75 20.5v-5.25a2.25 2.25 0 0 1 4.5 0v5.25" />
        </svg>
      );
    case "stethoscope":
      return (
        <svg {...shared}>
          <path d="M6 4.25v4.25a4.5 4.5 0 0 0 9 0V4.25" />
          <path d="M4.75 4.25h2.5M13.75 4.25h2.5" />
          <path d="M10.5 13v2.5a4.5 4.5 0 0 0 9 0v-2.25" />
          <circle cx="19.5" cy="11.5" r="1.75" fill="currentColor" fillOpacity="0.14" />
        </svg>
      );
    case "book":
      return (
        <svg {...shared}>
          <path
            d="M4.5 5.75A2.25 2.25 0 0 1 6.75 3.5H19v15.75H6.75A2.25 2.25 0 0 0 4.5 21.5V5.75Z"
            fill="currentColor"
            fillOpacity="0.08"
          />
          <path d="M4.5 19.25A2.25 2.25 0 0 1 6.75 17H19" />
          <path d="M8.5 8.25h6.5M8.5 11.5h4.5" />
        </svg>
      );
    case "clock":
      return (
        <svg {...shared}>
          <circle cx="12" cy="12" r="8.5" fill="currentColor" fillOpacity="0.07" />
          <path d="M12 7.5v4.75l3 1.75" />
        </svg>
      );
    case "search":
      return (
        <svg {...shared}>
          <circle cx="11" cy="11" r="6.75" fill="currentColor" fillOpacity="0.07" />
          <path d="m16 16 4.25 4.25" />
        </svg>
      );
    case "shield-check":
      return (
        <svg {...shared}>
          <path
            d="M12 21s7.5-3.6 7.5-9.6V5.6L12 3 4.5 5.6v5.8C4.5 17.4 12 21 12 21Z"
            fill="currentColor"
            fillOpacity="0.09"
          />
          <path d="m9 12 2 2.1 4.2-4.2" />
        </svg>
      );
    case "phone-alert":
      return (
        <svg {...shared}>
          <path
            d="M6.6 4.5h2.5l1.2 3.3-1.7 1.4a12.4 12.4 0 0 0 6.2 6.2l1.4-1.7 3.3 1.2v2.5a2 2 0 0 1-2.2 2A15.8 15.8 0 0 1 4.6 6.7a2 2 0 0 1 2-2.2Z"
            fill="currentColor"
            fillOpacity="0.1"
          />
          <path d="M16.5 4.25v4M16.5 11h.01" />
        </svg>
      );
    case "check-circle":
      return (
        <svg {...shared}>
          <circle cx="12" cy="12" r="8.75" fill="currentColor" fillOpacity="0.11" />
          <path d="m8.75 12.1 2.2 2.2 4.35-4.5" />
        </svg>
      );
    case "user-plus":
      return (
        <svg {...shared}>
          <circle cx="10" cy="8.5" r="3.5" fill="currentColor" fillOpacity="0.09" />
          <path d="M4.25 19.25a5.85 5.85 0 0 1 11.5 0" />
          <path d="M18.5 8.5v5M16 11h5" />
        </svg>
      );
    case "spark":
      return (
        <svg {...shared}>
          <path
            d="M12 3.75 13.9 9.1 19.25 11 13.9 12.9 12 18.25 10.1 12.9 4.75 11 10.1 9.1 12 3.75Z"
            fill="currentColor"
            fillOpacity="0.18"
          />
        </svg>
      );
    case "info":
    default:
      return (
        <svg {...shared}>
          <circle cx="12" cy="12" r="8.75" fill="currentColor" fillOpacity="0.08" />
          <path d="M12 11v5M12 8h.01" />
        </svg>
      );
  }
}
