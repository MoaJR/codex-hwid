import React from "react";
import type { PanelIconName } from "@/modules/account/panel-access.mjs";

export function PanelIcon({ name }: { name: PanelIconName | "menu" | "collapse" | "expand" | "logout" | "more" | "close" }) {
  const shared = {
    className: "app-nav-icon",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.75,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true as const,
    focusable: "false" as const,
  };

  switch (name) {
    case "home":
      return (
        <svg {...shared}>
          <path d="M4.5 10.5 12 4l7.5 6.5V19a1.5 1.5 0 0 1-1.5 1.5H6A1.5 1.5 0 0 1 4.5 19v-8.5Z" fill="currentColor" fillOpacity="0.08" />
          <path d="M9.75 20.5v-5.25a2.25 2.25 0 0 1 4.5 0v5.25" />
        </svg>
      );
    case "calendar":
      return (
        <svg {...shared}>
          <rect x="3.5" y="4.5" width="17" height="16" rx="2.5" fill="currentColor" fillOpacity="0.08" />
          <line x1="16" y1="2.5" x2="16" y2="6.25" />
          <line x1="8" y1="2.5" x2="8" y2="6.25" />
          <line x1="3.5" y1="9.5" x2="20.5" y2="9.5" />
          <circle cx="8.5" cy="14" r="1" fill="currentColor" stroke="none" />
          <circle cx="12" cy="14" r="1" fill="currentColor" stroke="none" />
          <circle cx="15.5" cy="14" r="1" fill="currentColor" stroke="none" />
        </svg>
      );
    case "patients":
      return (
        <svg {...shared}>
          <circle cx="9" cy="8.25" r="3" fill="currentColor" fillOpacity="0.08" />
          <path d="M3.75 19.5c0-2.9 2.35-5.25 5.25-5.25s5.25 2.35 5.25 5.25" />
          <path d="M15.5 5.9a2.75 2.75 0 0 1 0 5.2" />
          <path d="M17 14.5c2.05.35 3.5 1.9 3.5 4" />
        </svg>
      );
    case "record":
      return (
        <svg {...shared}>
          <path
            d="M7.25 3.75h7.5a2.25 2.25 0 0 1 2.25 2.25v11.75a2.25 2.25 0 0 1-2.25 2.25h-7.5A2.25 2.25 0 0 1 5 17.75V6a2.25 2.25 0 0 1 2.25-2.25Z"
            fill="currentColor"
            fillOpacity="0.08"
          />
          <line x1="8.5" y1="8.25" x2="15.5" y2="8.25" />
          <line x1="8.5" y1="12" x2="15.5" y2="12" />
          <line x1="8.5" y1="15.75" x2="12.75" y2="15.75" />
        </svg>
      );
    case "prescription":
      return (
        <svg {...shared}>
          <path
            d="M7.25 3.75h7.6a2.25 2.25 0 0 1 2.25 2.25v11.75a2.25 2.25 0 0 1-2.25 2.25h-7.6A2.25 2.25 0 0 1 5 17.75V6a2.25 2.25 0 0 1 2.25-2.25Z"
            fill="currentColor"
            fillOpacity="0.08"
          />
          <path d="M9.25 8.75h3.1a1.75 1.75 0 0 1 0 3.5h-3.1" />
          <path d="M11.9 12.25 14.25 16" />
        </svg>
      );
    case "documents":
      return (
        <svg {...shared}>
          <path
            d="M4.25 7.25A2.25 2.25 0 0 1 6.5 5h3.1a2.25 2.25 0 0 1 1.8.9l.85 1.15h5a2.25 2.25 0 0 1 2.25 2.25v7.45a2.25 2.25 0 0 1-2.25 2.25h-11a2.25 2.25 0 0 1-2.25-2.25V7.25Z"
            fill="currentColor"
            fillOpacity="0.08"
          />
          <path d="M12 16.75v-5.5" />
          <polyline points="9.75 13.5 12 11.25 14.25 13.5" />
        </svg>
      );
    case "support":
      return (
        <svg {...shared}>
          <path
            d="M12 20.25S4.75 15.9 4.75 10.4A4.15 4.15 0 0 1 12 7.3a4.15 4.15 0 0 1 7.25 3.1c0 5.5-7.25 9.85-7.25 9.85Z"
            fill="currentColor"
            fillOpacity="0.08"
          />
          <path d="M9.5 11.6h5" />
          <path d="M12 9.1v5" />
        </svg>
      );
    case "article":
      return (
        <svg {...shared}>
          <path d="M14 3.5H6.5A2.25 2.25 0 0 0 4.25 5.75v12.5A2.25 2.25 0 0 0 6.5 20.5h11a2.25 2.25 0 0 0 2.25-2.25V9.25L14 3.5Z" fill="currentColor" fillOpacity="0.08" />
          <polyline points="14 3.5 14 9.25 19.75 9.25" />
          <line x1="8.25" y1="13" x2="15.75" y2="13" />
          <line x1="8.25" y1="16.75" x2="13" y2="16.75" />
        </svg>
      );
    case "sliders":
      return (
        <svg {...shared}>
          <line x1="4" y1="6.5" x2="20" y2="6.5" />
          <line x1="4" y1="12" x2="20" y2="12" />
          <line x1="4" y1="17.5" x2="20" y2="17.5" />
          <circle cx="9" cy="6.5" r="2" fill="currentColor" />
          <circle cx="15" cy="12" r="2" fill="currentColor" />
          <circle cx="10.5" cy="17.5" r="2" fill="currentColor" />
        </svg>
      );
    case "shield":
      return (
        <svg {...shared}>
          <path d="M12 21.25s7.5-3.7 7.5-9.65V5.5L12 3 4.5 5.5v6.1c0 5.95 7.5 9.65 7.5 9.65Z" fill="currentColor" fillOpacity="0.08" />
          <path d="m9 12 2 2 4-4" />
        </svg>
      );
    case "collapse":
      return (
        <svg {...shared}>
          <polyline points="15 18 9 12 15 6" />
        </svg>
      );
    case "expand":
      return (
        <svg {...shared}>
          <polyline points="9 18 15 12 9 6" />
        </svg>
      );
    case "logout":
      return (
        <svg {...shared}>
          <path d="M9 20.5H5.5a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2H9" />
          <polyline points="15.5 16.5 20.5 12 15.5 7.5" />
          <line x1="20.5" y1="12" x2="9" y2="12" />
        </svg>
      );
    case "close":
      return (
        <svg {...shared}>
          <line x1="6" y1="6" x2="18" y2="18" />
          <line x1="18" y1="6" x2="6" y2="18" />
        </svg>
      );
    case "more":
    case "menu":
    default:
      return (
        <svg {...shared}>
          <line x1="4" y1="7" x2="20" y2="7" />
          <line x1="4" y1="12" x2="20" y2="12" />
          <line x1="4" y1="17" x2="20" y2="17" />
        </svg>
      );
  }
}
