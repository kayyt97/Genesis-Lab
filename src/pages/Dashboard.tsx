import { Link } from 'react-router-dom';
import { PageHeader } from '../components/ui/PageHeader';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Metric } from '../components/ui/Metric';
import { SimulationBadge } from '../components/ui/DisclaimerBanner';
import { AboutThisTool } from '../components/ui/AboutThisTool';
import { useAppState } from '../store/AppContext';

export function DashboardPage() {
  const { state } = useAppState();
  const activeExp = state.experiments.find((e) => e.status === 'active');
  const recentExps = state.experiments.slice(0, 3);
  const recentSamples = state.samples.filter((s) => s.status === 'active').slice(0, 3);
  const recentNotes = state.notebookEntries.slice(0, 3);
  const simStatus = state.activeSimulation?.status ?? 'idle';

  return (
    <div className="dashboard">
      <PageHeader
        title="Genesis Lab"
        subtitle={`Project: ${state.settings.currentProjectName}`}
      />

      <AboutThisTool
        title="Understanding the Dashboard"
        whatIsThis="Your home overview for the current project — active experiment, simulation status, quick links, and recent work."
        whyUseIt="Jump back into Virtual Lab, samples, or builders without hunting through the sidebar."
        whatCanILearn="What is in progress, how many experiments and samples you have saved locally, and which modules to open next."
        caveat="Status here reflects educational simulation state stored in this browser — not a clinical or institutional lab system."
      />

      <div className="dashboard-grid">
        <Card title="Current Experiment" badge={activeExp?.status ?? 'none'} className="span-2">
          {activeExp ? (
            <div className="current-exp">
              <h4>{activeExp.name}</h4>
              <p className="text-muted">{activeExp.researchQuestion}</p>
              <p>
                <strong>Hypothesis:</strong> {activeExp.hypothesis}
              </p>
              <Link to="/experiment-builder" className="link-action">
                Edit experiment →
              </Link>
            </div>
          ) : (
            <p className="text-muted">No active experiment. Create one to get started.</p>
          )}
        </Card>

        <Card title="Simulation Status">
          <div className="sim-status-panel">
            <SimulationBadge />
            <Metric
              label="Engine State"
              value={simStatus.charAt(0).toUpperCase() + simStatus.slice(1)}
              variant={simStatus === 'running' ? 'success' : 'default'}
            />
            {state.activeSimulation && (
              <>
                <Metric
                  label="Elapsed Time"
                  value={state.activeSimulation.timeHours.toFixed(1)}
                  unit="h"
                />
                <Metric
                  label="Tick"
                  value={state.activeSimulation.currentTick}
                />
              </>
            )}
          </div>
        </Card>

        <Card title="Genome Foundry" className="span-2">
          <p className="text-muted">
            Independent computational genomics division for public reference genomes, comparative trait evidence,
            and labelled hypothetical phenotype models. Existing Genesis Lab modules are unchanged.
          </p>
          <Link to="/genome-foundry" className="link-action">Open Genome Foundry →</Link>
        </Card>

        <Card title="Quick Actions">
          <div className="quick-actions">
            <Link to="/experiment-builder"><Button variant="primary">New Experiment</Button></Link>
            <Link to="/samples"><Button variant="secondary">Create Sample</Button></Link>
            <Link to="/virtual-lab"><Button variant="secondary">Open Virtual Lab</Button></Link>
            <Link to="/molecular-library"><Button variant="secondary">Browse Molecular Library</Button></Link>
            <Link to="/glossary"><Button variant="secondary">Open Glossary</Button></Link>
            <Link to="/hypothesis-builder"><Button variant="secondary">Hypothesis Builder</Button></Link>
            <Link to="/microscope"><Button variant="secondary">Digital Microscope</Button></Link>
            <Link to="/genome-foundry"><Button variant="secondary">Genome Foundry</Button></Link>
            <Link to="/copilot"><Button variant="secondary">Research Copilot</Button></Link>
          </div>
        </Card>

        <Card title="Recent Experiments">
          {recentExps.length === 0 ? (
            <p className="text-muted">No experiments yet.</p>
          ) : (
            <ul className="item-list">
              {recentExps.map((exp) => (
                <li key={exp.id}>
                  <span className="item-name">{exp.name}</span>
                  <span className={`status-pill status-${exp.status}`}>{exp.status}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Saved Samples">
          {recentSamples.length === 0 ? (
            <p className="text-muted">No active samples.</p>
          ) : (
            <ul className="item-list">
              {recentSamples.map((s) => (
                <li key={s.id}>
                  <span className="item-name">{s.name}</span>
                  <span className="item-meta">{s.id}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Recent Notebook Entries">
          {recentNotes.length === 0 ? (
            <p className="text-muted">No notebook entries.</p>
          ) : (
            <ul className="item-list">
              {recentNotes.map((n) => (
                <li key={n.id}>
                  <span className="item-name">{n.title}</span>
                  <span className="item-meta">
                    {new Date(n.dateTime).toLocaleDateString()}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="System Status" className="span-2">
          <div className="system-status">
            <div className="status-row">
              <span>Application</span>
              <span className="status-ok">Operational</span>
            </div>
            <div className="status-row">
              <span>Simulation Engine</span>
              <span className="status-ok">Prototype v1.0</span>
            </div>
            <div className="status-row">
              <span>Data Storage</span>
              <span className="status-ok">Local (browser)</span>
            </div>
            <div className="status-row">
              <span>Molecular Modelling</span>
              <span className="status-ok">Educational catalogue (Phase 5)</span>
            </div>
            <div className="status-row">
              <span>Experiments saved</span>
              <span>{state.experiments.length}</span>
            </div>
            <div className="status-row">
              <span>Samples registered</span>
              <span>{state.samples.length}</span>
            </div>
          </div>
        </Card>
      </div>

      <div className="dashboard-disclaimer">
        <p>
          <strong>Disclaimer:</strong> Genesis Lab is an educational scientific simulation
          and research workspace. All simulation outputs are labelled as educational models.
          This software does not provide medical diagnosis, clinical validation, or
          substitutes for institutional laboratory training.
        </p>
      </div>
    </div>
  );
}
