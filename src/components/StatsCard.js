import React from 'react';
import { cn } from '../lib/utils';

export const StatsCard = ({ title, value, description, icon: Icon, trend, className }) => {
  return (
    <div
      className={cn(
        'bg-card text-card-foreground border border-border rounded-lg shadow-sm p-6 transition-shadow hover:shadow-md',
        className
      )}
      data-testid={`stats-card-${title.toLowerCase().replace(/\s+/g, '-')}`}
    >
      <div className="flex min-w-0 items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-muted-foreground">{title}</p>
          <p className="text-2xl font-bold mt-2 break-words">{value}</p>
          {description && (
            <p className="text-xs text-muted-foreground mt-1 break-words">{description}</p>
          )}
        </div>
        {Icon && (
          <div className="h-12 w-12 shrink-0 rounded-md bg-primary/10 flex items-center justify-center">
            <Icon className="h-6 w-6 text-primary" />
          </div>
        )}
      </div>
      {trend && (
        <div className="mt-4 text-xs">
          <span
            className={cn(
              'font-medium',
              trend > 0 ? 'text-green-600' : 'text-red-600'
            )}
          >
            {trend > 0 ? '+' : ''}
            {trend}%
          </span>
          <span className="text-muted-foreground ml-1">from last month</span>
        </div>
      )}
    </div>
  );
};
