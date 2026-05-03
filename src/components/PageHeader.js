import React from 'react';
import { cn } from '../lib/utils';

export const PageHeader = ({ title, description, action, className }) => {
  return (
    <div
      className={cn(
        'flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6',
        className
      )}
    >
      <div className="min-w-0">
        <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
        {description && (
          <p className="text-muted-foreground mt-1 break-words">{description}</p>
        )}
      </div>
      {action && <div className="w-full sm:w-auto min-w-0">{action}</div>}
    </div>
  );
};
