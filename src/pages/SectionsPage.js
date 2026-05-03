import React, { useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Loader2 } from 'lucide-react';

/**
 * Legacy route: /academics/Sections (and /academics/sections).
 * Sections are managed on Classes & sections — redirect with state to open the inline panel.
 */
const SectionsPage = () => {
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    const st = location.state || {};
    const id = st.id ?? st.classId ?? st.ClassId;
    if (!id) {
      navigate('/academics/classes', { replace: true });
      return;
    }
    navigate('/academics/classes', {
      replace: true,
      state: {
        openSectionsForClass: {
          id,
          name: st.name ?? st.Name ?? 'Class',
          capacity: st.quantity ?? st.capacity ?? st.Capacity,
          sessionId:
            st.academicSessionId ??
            st.AcademicSessionId ??
            st.sessionId ??
            st.SessionId ??
            null,
        },
      },
    });
  }, [navigate, location.state]);

  return (
    <div className="flex min-h-[50vh] items-center justify-center bg-background">
      <Loader2 className="h-8 w-8 animate-spin text-primary" aria-label="Redirecting" />
    </div>
  );
};

export default SectionsPage;
