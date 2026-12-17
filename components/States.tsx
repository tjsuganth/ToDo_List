import type { ReactNode } from 'react';
import { CircleAlert, CircleDashed } from 'lucide-react';

export function LoadingState({ label = 'Gathering your tasks...' }: { label?: string }) {
  return (
    <div className="loading-state" role="status" aria-live="polite">
      <span className="spinner" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="error-state" role="alert">
      <CircleAlert size={24} strokeWidth={1.5} aria-hidden="true" />
      <div>
        <h2>Something went wrong.</h2>
        <p>{message}</p>
      </div>
      {onRetry && (
        <button type="button" className="btn btn-small" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}

interface EmptyStateProps {
  title: string;
  text: string;
  action?: ReactNode;
  compact?: boolean;
}

export function EmptyState({ title, text, action, compact = false }: EmptyStateProps) {
  return (
    <div className={`empty-state${compact ? ' is-compact' : ''}`}>
      <span className="empty-mark" aria-hidden="true">
        <CircleDashed size={compact ? 20 : 24} strokeWidth={1.4} />
      </span>
      <h2 className="empty-title">{title}</h2>
      <p className="empty-text">{text}</p>
      {action}
    </div>
  );
}
