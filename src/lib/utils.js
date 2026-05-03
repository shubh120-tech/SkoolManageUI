import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs) {
  return twMerge(clsx(inputs));
}

/**
 * Format date to readable string
 * @param {string|Date} date
 * @returns {string}
 */
export function formatDate(date) {
  if (!date) return '-';
  return new Date(date).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

/**
 * Format currency
 * @param {number} amount
 * @returns {string}
 */
export function formatCurrency(amount) {
  if (amount === null || amount === undefined) return '-';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
  }).format(amount);
}

/**
 * Check if user has permission
 * @param {string[]} userPermissions
 * @param {string} requiredPermission
 * @returns {boolean}
 */
export function hasPermission(userPermissions, requiredPermission) {
  if (!userPermissions || !Array.isArray(userPermissions)) return false;
  return userPermissions.includes(requiredPermission);
}

/**
 * Get initials from full name
 * @param {string} name
 * @returns {string}
 */
export function getInitials(name) {
  if (!name) return '?';
  const parts = name.trim().split(' ');
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
  return (
    parts[0].charAt(0).toUpperCase() +
    parts[parts.length - 1].charAt(0).toUpperCase()
  );
}

/**
 * Map API error response to a user-friendly message for duplicate/validation issues.
 * Backend returns PascalCase or camelCase; DB/procedure text is in `message` / `Message`.
 * @param {{ message?: string, Message?: string, errorCode?: string, ErrorCode?: string } | null} response - API error response
 * @param {string} fallback - Default message if nothing matches
 * @returns {string}
 */
export function getApiErrorMessage(response, fallback = 'Something went wrong. Please try again.') {
  if (!response) return fallback;
  const msg = String(response.message ?? response.Message ?? '').trim();
  const code = String(response.errorCode ?? response.ErrorCode ?? '').toUpperCase();

  // Prefer explicit server text for business rules and conflicts (includes DB-mapped duplicate messages).
  if (msg && (code === 'BUSINESS_RULE' || code === 'CONFLICT')) {
    const m = msg.toLowerCase();
    if (m.includes('school code') && m.includes('already')) return msg;
    if (m.includes('section') && m.includes('already')) return msg;
    if (m.includes('class') && m.includes('already') && m.includes('session')) return msg;
    if (m.includes('duplicate student email') || m.includes('student with this email')) return msg;
    if (m.includes('duplicate staff email') || m.includes('staff member with this email')) return msg;
    return msg;
  }

  if (msg) {
    const m = msg.toLowerCase();
    if (m.includes('duplicate key') && m.includes('email')) {
      return 'This email is already registered. Please use a different email.';
    }
    if (m.includes('duplicate') && m.includes('email')) {
      return 'This email is already registered. Please use a different email.';
    }
    if (m.includes('duplicate') && (m.includes('aadhar') || m.includes('aadhaar'))) {
      return 'This Aadhar number is already registered. Please check and try again.';
    }
    if (m.includes('duplicate') && (m.includes('mobile') || m.includes('phone') || m.includes('parent_mobile'))) {
      return 'This mobile number is already registered. Please use a different number.';
    }
    if (m.includes('duplicate') && m.includes('receipt')) {
      return 'This receipt number is already used. Please use a different receipt number.';
    }
    if (m.includes('duplicate') && m.includes('staff')) {
      return 'This staff email is already registered. Please use a different email.';
    }
    if (m.includes('duplicate') && m.includes('student')) {
      return 'This student email is already registered. Please use a different email.';
    }
    if (m.includes('already exists')) return msg;
    if (m.includes('invalid credentials') || m.includes('invalid current password')) return msg;
    if (m.includes('not found')) return msg;
    if (m.includes('section name already') || m.includes('section with this name')) return msg;
    if (m.includes('class name already') || m.includes('class with this name')) return msg;
    if (m.includes('school code already')) return msg;
    if (m.includes('admission number') || m.includes('admission_no')) return msg;
  }

  if (code === 'CONFLICT') {
    return msg || 'This record already exists (duplicate value). Please change the conflicting field and try again.';
  }
  if (code === 'VALIDATION_ERROR' || code === 'VALIDATION') {
    return msg || 'Please check the details you entered and try again.';
  }
  if (code === 'BUSINESS_RULE' && msg) return msg;

  return msg || fallback;
}

/**
 * Refetch header notification queries after leave, announcements, payroll, etc.
 * @param {import('@tanstack/react-query').QueryClient} queryClient
 */
export function invalidateNotificationQueries(queryClient) {
  queryClient.invalidateQueries({ queryKey: ['notifications-unread-count'] });
  queryClient.invalidateQueries({ queryKey: ['notifications-list'] });
}
