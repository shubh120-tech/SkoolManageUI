import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AppLayout } from '../components/AppLayout';
import { API_BASE_URL } from '../lib/api';
import { Button } from '../components/ui/button';
import { Loader2 } from 'lucide-react';

const SuperAdminHangfirePage = () => {
  const navigate = useNavigate();
  const didOpenRef = useRef(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (didOpenRef.current) return;
    didOpenRef.current = true;

    const token = localStorage.getItem('access_token');
    if (!token) {
      setError('Session expired. Please login again.');
      return;
    }

    const base = String(API_BASE_URL || '').replace(/\/+$/, '');
    const url = `${base}/hangfire?access_token=${encodeURIComponent(token)}`;

    window.open(url, '_blank', 'noopener,noreferrer');
  }, []);

  return (
    <AppLayout>
      <div className="max-w-2xl">
        <h2 className="text-2xl font-bold mb-2">Background Jobs</h2>
        <p className="text-muted-foreground mb-4">
          Opening Hangfire dashboard in a new tab…
        </p>
        {error ? (
          <div className="bg-destructive/10 text-destructive p-3 rounded mb-4">
            {error}
          </div>
        ) : null}
        <div className="flex items-center gap-2">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span className="text-sm text-muted-foreground">Please wait.</span>
        </div>

        <div className="mt-6">
          <Button variant="outline" onClick={() => navigate('/superadmin/dashboard')}>
            Back to dashboard
          </Button>
        </div>
      </div>
    </AppLayout>
  );
};

export default SuperAdminHangfirePage;

