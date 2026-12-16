import React from "react";
import {
  ARTICLE_STATUS_LABELS,
  type ArticleStatusName,
} from "@/modules/content/workflow.mjs";

export function ArticleStatusBadge({ status }: { status: ArticleStatusName }) {
  let variantClass = "";
  if (status === "PUBLISHED") {
    variantClass = "status-success";
  } else if (status === "IN_REVIEW") {
    variantClass = "status-warning";
  } else if (status === "ARCHIVED") {
    variantClass = "status-info";
  }

  return (
    <span className={`status-badge ${variantClass}`.trim()}>
      <span className="status-badge-dot" aria-hidden="true" />
      {ARTICLE_STATUS_LABELS[status] ?? status}
    </span>
  );
}
