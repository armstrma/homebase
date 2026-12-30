import React from 'react';

interface EmptyStateProps {
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  secondaryLabel?: string;
  onSecondary?: () => void;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  message,
  actionLabel,
  onAction,
  secondaryLabel,
  onSecondary,
}) => (
  <div className="empty-state">
    <p>{message}</p>
    {(actionLabel || secondaryLabel) && (
      <div className="page-actions">
        {secondaryLabel && onSecondary && (
          <button type="button" className="btn" onClick={onSecondary}>
            {secondaryLabel}
          </button>
        )}
        {actionLabel && onAction && (
          <button type="button" className="btn btn-primary" onClick={onAction}>
            {actionLabel}
          </button>
        )}
      </div>
    )}
  </div>
);
