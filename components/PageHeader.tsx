import Link from 'next/link';
import type { ReactNode } from 'react';
import { ArrowLeft } from 'lucide-react';
import { SketchUnderline } from './Sketch';

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  backHref?: string;
  backLabel?: string;
  right?: ReactNode;
}

export function PageHeader({ title, subtitle, backHref, backLabel = 'Back', right }: PageHeaderProps) {
  return (
    <header className="page-head">
      <div className="page-head-main">
        {backHref && (
          <Link href={backHref} className="back-link">
            <ArrowLeft size={16} strokeWidth={1.6} aria-hidden="true" />
            <span>{backLabel}</span>
          </Link>
        )}
        <div className="title-wrap">
          <h1>{title}</h1>
          <SketchUnderline />
        </div>
        {subtitle && <p className="page-sub">{subtitle}</p>}
      </div>
      {right && <div className="head-side">{right}</div>}
    </header>
  );
}
