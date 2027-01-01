import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Button } from '../ui/Button';
import { ResearchCopilotWorkspace } from './ResearchCopilotWorkspace';

export function CopilotDrawer() {
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const onCopilotPage = location.pathname === '/copilot';

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);

  if (onCopilotPage) return null;

  return (
    <>
      <button
        type="button"
        className="copilot-fab"
        onClick={() => setOpen(true)}
        aria-expanded={open}
        aria-controls="genesis-copilot-drawer"
      >
        Research Copilot
      </button>
      {open && (
        <div className="copilot-drawer-backdrop" onClick={() => setOpen(false)}>
          <aside
            id="genesis-copilot-drawer"
            className="copilot-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="Genesis Research Copilot"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="copilot-drawer-header">
              <div>
                <strong>Genesis Research Copilot</strong>
                <p className="text-muted">Available from every Genesis module</p>
              </div>
              <div className="copilot-actions">
                <Link className="copilot-full-link" to="/copilot" onClick={() => setOpen(false)}>
                  Open full panel
                </Link>
                <Button variant="ghost" onClick={() => setOpen(false)}>Close</Button>
              </div>
            </div>
            <ResearchCopilotWorkspace compact />
          </aside>
        </div>
      )}
    </>
  );
}
