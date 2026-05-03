import React from 'react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from './ui/alert-dialog';
import { Loader2 } from 'lucide-react';
import { cn } from '../lib/utils';
import { buttonVariants } from './ui/button';

/**
 * Modern confirmation dialog (replaces window.confirm).
 * @param {boolean} open - Controlled open state
 * @param {(open: boolean) => void} onOpenChange - Called when open state should change
 * @param {string} title - Dialog title
 * @param {string} description - Dialog description
 * @param {string} [confirmLabel='Confirm'] - Confirm button text
 * @param {string} [cancelLabel='Cancel'] - Cancel button text
 * @param {'default'|'destructive'} [variant='default'] - Confirm button style
 * @param {() => void | Promise<void>} onConfirm - Called when user confirms
 * @param {boolean} [loading=false] - Show loading state on confirm button
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'default',
  onConfirm,
  loading = false,
}) {
  const handleConfirm = () => {
    const result = onConfirm?.();
    if (result && typeof result.then === 'function') {
      result.then(() => onOpenChange?.(false)).catch(() => {});
    } else {
      onOpenChange?.(false);
    }
  };

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="sm:max-w-md">
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="gap-2 sm:gap-0">
          <AlertDialogCancel disabled={loading}>{cancelLabel}</AlertDialogCancel>
          <AlertDialogAction
            onClick={(e) => {
              e.preventDefault();
              handleConfirm();
            }}
            className={cn(variant === 'destructive' && buttonVariants({ variant: 'destructive' }))}
            disabled={loading}
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            {confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
