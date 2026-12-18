import React from "react";
import Link from "next/link";

export interface PanelListItemProps {
  title: React.ReactNode;
  meta?: React.ReactNode;
  leading?: React.ReactNode;
  trailing?: React.ReactNode;
  href?: string;
  onClick?: () => void;
}

export function PanelListItem({ title, meta, leading, trailing, href, onClick }: PanelListItemProps) {
  const content = (
    <>
      {leading && <span className="panel-list-leading">{leading}</span>}
      <span className="panel-list-body">
        <span className="panel-list-title">{title}</span>
        {meta && <span className="panel-list-meta">{meta}</span>}
      </span>
      {trailing && <span className="panel-list-trailing">{trailing}</span>}
    </>
  );

  if (href) {
    return (
      <li>
        <Link href={href} className="panel-list-item">
          {content}
        </Link>
      </li>
    );
  }
  if (onClick) {
    return (
      <li>
        <button type="button" className="panel-list-item panel-list-item-interactive" onClick={onClick}>
          {content}
        </button>
      </li>
    );
  }
  return (
    <li>
      <div className="panel-list-item">{content}</div>
    </li>
  );
}

export function PanelList({ children, ariaLabel }: { children: React.ReactNode; ariaLabel?: string }) {
  return (
    <ul className="panel-list" aria-label={ariaLabel}>
      {children}
    </ul>
  );
}
