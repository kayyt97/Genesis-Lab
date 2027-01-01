import { useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { useAppState } from '../../store/AppContext';
import {
  CopilotApiError,
  analyseSimulationResults,
  estimateCopilotCost,
  generateStudyDesign,
  getCopilotStatus,
  getCopilotUsage,
  loginCopilot,
  logoutCopilot,
  registerCopilot,
  retrieveCopilotLiterature,
  saveCopilotAdminSettings,
} from '../../services/copilotApi';
import {
  duplicateCopilotStudy,
  exportCopilotStudy,
  loadCopilotStudies,
  upsertCopilotStudy,
} from '../../services/copilotPersistence';
import { detectResearchArea } from '../../services/researchAreaDetect';
import { runApprovedCopilotSimulation } from '../../services/copilotSimulation';
import { assessSimulationCompatibility, validateStudyDesign } from '../../services/copilotStudyValidation';
import { buildCatalogueContext } from '../../services/copilotCatalogue';
import { enrichCopilotStudy } from '../../services/copilotFoundryEnrichment';
import { FoundryParameterEditor } from './FoundryParameterEditor';
import {
  RESEARCH_AREA_LABELS,
  type CopilotModelRole,
  type CopilotStatus,
  type CopilotStudyDesign,
  type ResearchArea,
  type SavedCopilotStudy,
} from '../../types/copilot';

function download(filename: string, contents: string) {
  const blob = new Blob([contents], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function money(value: number | undefined) {
  return `$${(value ?? 0).toFixed(4)}`;
}

export function ResearchCopilotWorkspace({ compact = false }: { compact?: boolean }) {
  const location = useLocation();
  const { state } = useAppState();
  const [status, setStatus] = useState<CopilotStatus | null>(null);
  const [statusError, setStatusError] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [objective, setObjective] = useState('');
  const [researchArea, setResearchArea] = useState<ResearchArea>('general');
  const [areaLocked, setAreaLocked] = useState(false);
  const [modelRole, setModelRole] = useState<CopilotModelRole>('research');
  const [estimate, setEstimate] = useState<{ estimatedUsd: number; expensive: boolean; model: string } | null>(null);
  const [approveExpensive, setApproveExpensive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [abort, setAbort] = useState<AbortController | null>(null);
  const [study, setStudy] = useState<CopilotStudyDesign | null>(null);
  const [saved, setSaved] = useState<SavedCopilotStudy[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [compareId, setCompareId] = useState<string | null>(null);
  const [accepted, setAccepted] = useState(false);
  const [literature, setLiterature] = useState<Array<Record<string, string>>>([]);
  const [usage, setUsage] = useState<Array<Record<string, unknown>>>([]);
  const [adminDaily, setAdminDaily] = useState('1');
  const [adminMonthly, setAdminMonthly] = useState('10');

  const project = state.projects.find((item) => item.id === state.settings.activeProjectId);
  const context = useMemo(
    () => ({
      route: location.pathname,
      activeProject: project
        ? {
            id: project.id,
            title: project.title,
            researchQuestion: project.researchQuestion,
            hypothesis: project.hypothesis,
          }
        : null,
      activeSimulation: state.activeSimulation
        ? {
            id: state.activeSimulation.id,
            organismId: state.activeSimulation.organismId,
            status: state.activeSimulation.status,
            timeHours: state.activeSimulation.timeHours,
            environment: state.activeSimulation.environment,
            organismState: state.activeSimulation.organismState,
          }
        : null,
      controlSimulation: state.controlSimulation
        ? {
            id: state.controlSimulation.id,
            organismState: state.controlSimulation.organismState,
            environment: state.controlSimulation.environment,
          }
        : null,
      experimentSetup: state.activeExperimentSetup
        ? {
            id: state.activeExperimentSetup.id,
            catalogueEntryId: state.activeExperimentSetup.catalogueEntryId,
            environment: state.activeExperimentSetup.environment,
          }
        : null,
      genomeUploadPresent: Boolean(state.genomeUpload),
      catalogueContext: buildCatalogueContext(objective),
      note: 'Uploaded genomic variants are not transmitted to the Copilot. Catalogue context contains metadata only, not genome sequences.',
    }),
    [location.pathname, project, state.activeSimulation, state.controlSimulation, state.activeExperimentSetup, state.genomeUpload, objective],
  );

  const refreshStatus = async () => {
    try {
      const next = await getCopilotStatus();
      setStatus(next);
      setStatusError('');
      setAdminDaily(String(next.limits.dailyLimitUsd));
      setAdminMonthly(String(next.limits.monthlyLimitUsd));
    } catch (err) {
      setStatus(null);
      setStatusError(err instanceof Error ? err.message : 'Copilot backend is unavailable.');
    }
  };

  useEffect(() => {
    setSaved(loadCopilotStudies());
    void refreshStatus();
  }, []);

  useEffect(() => {
    if (!areaLocked) setResearchArea(detectResearchArea(objective, location.pathname));
  }, [objective, location.pathname, areaLocked]);

  useEffect(() => {
    if (!status?.authorised || !objective.trim()) {
      setEstimate(null);
      return;
    }
    const handle = window.setTimeout(() => {
      estimateCopilotCost({ purpose: 'study-design', modelRole, text: objective })
        .then((result) => setEstimate(result))
        .catch(() => setEstimate(null));
    }, 400);
    return () => window.clearTimeout(handle);
  }, [objective, modelRole, status?.authorised]);

  const activeSaved = saved.find((item) => item.id === activeId) ?? null;
  const compareSaved = saved.find((item) => item.id === compareId) ?? null;
  const compatibility = study ? assessSimulationCompatibility(study.simulationPlan) : null;

  const runGenerate = async () => {
    setError('');
    if (!objective.trim()) {
      setError('Enter a research objective first.');
      return;
    }
    if (estimate?.expensive && !approveExpensive) {
      setError('This request is estimated as unusually expensive. Tick the approval box to continue.');
      return;
    }
    const controller = new AbortController();
    setAbort(controller);
    setBusy(true);
    try {
      const literatureResult = await retrieveCopilotLiterature(objective, controller.signal).catch(() => ({ records: [] }));
      setLiterature(literatureResult.records ?? []);
      const result = await generateStudyDesign({
        objective,
        researchArea,
        modelRole,
        context,
        approveExpensive,
        signal: controller.signal,
      });
      setStudy(enrichCopilotStudy(result.study, objective));
      setAccepted(false);
      await refreshStatus();
    } catch (err) {
      if (controller.signal.aborted) setError('Request cancelled.');
      else setError(err instanceof CopilotApiError ? err.message : 'Study generation failed.');
    } finally {
      setBusy(false);
      setAbort(null);
    }
  };

  const saveCurrent = () => {
    if (!study) return;
    const errors = validateStudyDesign(study);
    if (errors.length) {
      setError(errors.join(' '));
      return;
    }
    const now = new Date().toISOString();
    const record: SavedCopilotStudy = {
      id: activeId ?? `COPILOT-${Date.now().toString(36).toUpperCase()}`,
      createdAt: activeSaved?.createdAt ?? now,
      updatedAt: now,
      objective,
      researchArea,
      modelRole,
      study,
      acceptedParameters: accepted,
      simulation: activeSaved?.simulation,
      analysis: activeSaved?.analysis,
    };
    setSaved(upsertCopilotStudy(record));
    setActiveId(record.id);
  };

  const runSimulation = () => {
    if (!study) return;
    if (!accepted) {
      setError('Accept or edit the recommended parameters before running the simulation.');
      return;
    }
    try {
      const simulation = runApprovedCopilotSimulation(study);
      setStudy({ ...study });
      const now = new Date().toISOString();
      const record: SavedCopilotStudy = {
        id: activeId ?? `COPILOT-${Date.now().toString(36).toUpperCase()}`,
        createdAt: activeSaved?.createdAt ?? now,
        updatedAt: now,
        objective,
        researchArea,
        modelRole,
        study,
        acceptedParameters: true,
        simulation,
      };
      setSaved(upsertCopilotStudy(record));
      setActiveId(record.id);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Simulation failed.');
    }
  };

  const runAnalysis = async () => {
    if (!study || !activeSaved?.simulation) {
      setError('Run an approved simulation before requesting analysis. The Copilot will not invent results.');
      return;
    }
    const controller = new AbortController();
    setAbort(controller);
    setBusy(true);
    try {
      const result = await analyseSimulationResults({
        study,
        simulationResults: activeSaved.simulation,
        modelRole: 'research',
        approveExpensive,
        signal: controller.signal,
      });
      const updated = { ...activeSaved, analysis: result.analysis, updatedAt: new Date().toISOString() };
      setSaved(upsertCopilotStudy(updated));
      await refreshStatus();
    } catch (err) {
      setError(err instanceof CopilotApiError ? err.message : 'Analysis failed.');
    } finally {
      setBusy(false);
      setAbort(null);
    }
  };

  return (
    <div className={`copilot-workspace ${compact ? 'copilot-compact' : ''}`}>
      <p className="safety-notice">
        Genesis Research Copilot designs and interprets <strong>in silico</strong> studies.
        Simulated outputs are educational model results, not clinical findings, treatments, or cures.
        Uploaded genomic data stays on this device.
      </p>

      {statusError && (
        <Card title="Access and spending" badge="API unavailable">
          <p className="copilot-error">Backend unavailable: {statusError}. Copilot AI calls require the Genesis API.</p>
          <p className="text-muted">
            Local daily and monthly limits default to $1 and $10 once the backend is reachable.
            The PPQ API key stays on the server and is never stored in this browser.
          </p>
        </Card>
      )}

      {status && (
        <Card title="Access and spending" badge={status.configured ? 'PPQ configured' : 'PPQ key missing'}>
          <p className="text-muted">{status.note}</p>
          <dl className="detail-dl">
            <dt>Signed in</dt><dd>{status.authenticated ? 'Yes' : 'No'}</dd>
            <dt>Authorised</dt><dd>{status.authorised ? 'Yes' : 'No'}</dd>
            <dt>Today</dt><dd>{money(status.spend.dailySpentUsd)} / ${status.limits.dailyLimitUsd.toFixed(2)}</dd>
            <dt>This month</dt><dd>{money(status.spend.monthlySpentUsd)} / ${status.limits.monthlyLimitUsd.toFixed(2)}</dd>
          </dl>
          {!status.authenticated && (
            <div className="copilot-auth">
              <label>Email<input value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" /></label>
              <label>Password<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" /></label>
              <div className="copilot-actions">
                <Button onClick={() => loginCopilot(email, password).then(refreshStatus).catch((err) => setError(err.message))}>Sign in</Button>
                <Button variant="secondary" onClick={() => registerCopilot(email, password).then(refreshStatus).catch((err) => setError(err.message))}>Create account</Button>
              </div>
              <p className="text-muted">Creating an account does not grant Copilot access. An administrator must authorise the email.</p>
            </div>
          )}
          {status.authenticated && (
            <Button variant="secondary" onClick={() => logoutCopilot().then(refreshStatus)}>Sign out</Button>
          )}
        </Card>
      )}

      <Card title="Research objective">
        <label>
          Natural-language objective
          <textarea value={objective} onChange={(e) => setObjective(e.target.value)} rows={compact ? 3 : 5} placeholder="Example: Compare modelled A549 viability under altered oxygen using the educational Virtual Lab engine." />
        </label>
        <div className="copilot-grid">
          <label>
            Research area
            <select
              value={researchArea}
              onChange={(e) => {
                setAreaLocked(true);
                setResearchArea(e.target.value as ResearchArea);
              }}
            >
              {Object.entries(RESEARCH_AREA_LABELS).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </label>
          <label>
            Model
            <select value={modelRole} onChange={(e) => setModelRole(e.target.value as CopilotModelRole)}>
              <option value="research">Research · {status?.models.research ?? 'openai/gpt-6.2-sol'}</option>
              <option value="economical">Economical · {status?.models.economical ?? 'openai/gpt-6-luna'}</option>
            </select>
          </label>
        </div>
        <p className="text-muted">Area detection is automatic until you choose a value. Simple classification can use the economical model; study generation uses the research model by default.</p>
        <dl className="detail-dl">
          <dt>Active project</dt><dd>{project?.title ?? 'None selected'}</dd>
          <dt>Active simulation</dt><dd>{state.activeSimulation ? `${state.activeSimulation.organismId} · ${state.activeSimulation.status}` : 'None'}</dd>
          <dt>Current module</dt><dd>{location.pathname}</dd>
        </dl>
        <p className="text-muted">
          Estimated cost: {estimate ? money(estimate.estimatedUsd) : 'unavailable until the Copilot API responds'}
          {estimate?.expensive ? ' · unusually expensive' : ''}
        </p>
        {estimate?.expensive && (
          <label className="checkbox-label">
            <input type="checkbox" checked={approveExpensive} onChange={(e) => setApproveExpensive(e.target.checked)} />
            I approve this unusually expensive request
          </label>
        )}
        <div className="copilot-actions">
          <Button onClick={() => void runGenerate()} disabled={busy || !status?.authorised || Boolean(statusError)}>Generate Study Design</Button>
          {busy && <Button variant="secondary" onClick={() => abort?.abort()}>Cancel</Button>}
        </div>
        {busy && <p className="text-muted">Working… literature lookup and study generation run only after you click Generate.</p>}
        {error && <p className="copilot-error">{error}</p>}
      </Card>

      {literature.length > 0 && (
        <Card title="Retrieved source records">
          <ul className="item-list">
            {literature.slice(0, 12).map((record, index) => (
              <li key={`${record.identifier ?? index}`}>
                <span className="item-name">{record.source}: {record.title}</span>
                <span className="item-meta">{record.identifier} · {record.evidenceLabel}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {study && (
        <Card title="Editable study preview" badge={study.confidenceAssessment.overall}>
          <label>Research title<input value={study.researchTitle} onChange={(e) => setStudy({ ...study, researchTitle: e.target.value })} /></label>
          <label>Research question<textarea value={study.researchQuestion} onChange={(e) => setStudy({ ...study, researchQuestion: e.target.value })} /></label>
          <label>Scientific rationale<textarea value={study.scientificRationale} onChange={(e) => setStudy({ ...study, scientificRationale: e.target.value })} /></label>
          <label>Primary hypothesis<textarea value={study.primaryHypothesis} onChange={(e) => setStudy({ ...study, primaryHypothesis: e.target.value })} /></label>
          <label>Secondary hypotheses<textarea value={study.secondaryHypotheses.join('\n')} onChange={(e) => setStudy({ ...study, secondaryHypotheses: e.target.value.split('\n').filter(Boolean) })} /></label>
          <p><strong>Evidence:</strong> {study.supportingEvidence.map((item) => `${item.statement} [${item.evidenceLabel}]`).join(' ')}</p>
          <p><strong>Genes / pathways:</strong> {study.genesAndPathways.map((item) => `${item.name} (${item.relation})`).join(', ') || 'None listed'}</p>
          <p><strong>Causal vs association:</strong> {study.causalVsAssociationNotes.join(' ')}</p>
          <p><strong>Intervention cautions:</strong> {study.interventionCautions.join(' ')}</p>
          <p><strong>Variables:</strong> independent {study.independentVariables.map((item) => item.name).join(', ')}; dependent {study.dependentVariables.map((item) => item.name).join(', ')}</p>
          <p><strong>Groups:</strong> {study.experimentalGroups.join(', ')} vs {study.controlGroups.join(', ')}</p>
          <p><strong>Sample size:</strong> {study.sampleSize.proposed} — {study.sampleSize.justification}</p>
          <label>
            Duration (hours)
            <input
              type="number"
              value={study.simulationPlan.durationHours}
              onChange={(e) => setStudy({
                ...study,
                simulationPlan: { ...study.simulationPlan, durationHours: Number(e.target.value) },
              })}
            />
          </label>
          <FoundryParameterEditor
            study={study}
            onChange={(next) => {
              setStudy(next);
              setAccepted(false);
            }}
            onRevalidate={() => {
              setStudy(enrichCopilotStudy(study, objective || `${study.researchTitle} ${study.researchQuestion}`));
              setAccepted(false);
              setError('');
            }}
          />
          {study.simulationPlan.experimentalEnvironment && (
            <div className="copilot-grid">
              <label>Experimental pH<input type="number" step="0.1" value={study.simulationPlan.experimentalEnvironment.ph} onChange={(e) => setStudy({
                ...study,
                simulationPlan: {
                  ...study.simulationPlan,
                  experimentalEnvironment: { ...study.simulationPlan.experimentalEnvironment!, ph: Number(e.target.value) },
                },
              })} /></label>
              <label>Control pH<input type="number" step="0.1" value={study.simulationPlan.controlEnvironment?.ph ?? 7} onChange={(e) => setStudy({
                ...study,
                simulationPlan: {
                  ...study.simulationPlan,
                  controlEnvironment: { ...(study.simulationPlan.controlEnvironment ?? study.simulationPlan.experimentalEnvironment!), ph: Number(e.target.value) },
                },
              })} /></label>
            </div>
          )}
          <p><strong>Unsupported parameters:</strong> {compatibility?.unsupported.join(', ') || 'None identified'}</p>
          {compatibility && !compatibility.runnable && <p className="copilot-error">{compatibility.reasons.join(' ')}</p>}
          <p className="text-muted">{study.integrityStatement}</p>
          <label className="checkbox-label">
            <input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} />
            I accept the recommended parameters, including any manual edits
          </label>
          <div className="copilot-actions">
            <Button variant="secondary" onClick={saveCurrent}>Save study</Button>
            <Button onClick={runSimulation} disabled={!compatibility?.runnable}>Approve and Run Simulation</Button>
          </div>
        </Card>
      )}

      {activeSaved?.simulation && (
        <Card title="Actual simulated results" badge="ENGINE OUTPUT">
          <p className="text-muted">These numbers come from the Genesis simulation engine, not from the language model.</p>
          {activeSaved.simulation.comparisons.length > 0 && (
            <table className="copilot-table">
              <thead><tr><th>Metric</th><th>Experimental</th><th>Control</th><th>Delta</th></tr></thead>
              <tbody>
                {activeSaved.simulation.comparisons.map((row) => (
                  <tr key={row.name}>
                    <td>{row.name}</td>
                    <td>{row.experimental ?? 'not measured'}</td>
                    <td>{row.control ?? 'not measured'}</td>
                    <td>{row.delta ?? 'n/a'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {activeSaved.simulation.foundryOutcome && (
            <div>
              <p><strong>Foundry category:</strong> {activeSaved.simulation.foundryOutcome.category}</p>
              <p>{activeSaved.simulation.foundryOutcome.possibleDisruption.join(' ')}</p>
            </div>
          )}
          <div className="copilot-actions">
            <Button onClick={() => void runAnalysis()} disabled={busy}>Interpret actual results</Button>
            <Button variant="secondary" onClick={() => download(`${activeSaved.id}.json`, exportCopilotStudy(activeSaved))}>Export study and results</Button>
          </div>
        </Card>
      )}

      {activeSaved?.analysis && (
        <Card title="AI interpretation and research report">
          <p><strong>Observed simulated outcomes</strong></p>
          <ul>{activeSaved.analysis.observedSimulatedOutcomes.map((item) => <li key={item}>{item}</li>)}</ul>
          <p><strong>Interpretation (AI-generated, distinct from engine output)</strong></p>
          <ul>{activeSaved.analysis.interpretation.map((item) => <li key={item}>{item}</li>)}</ul>
          <p>{activeSaved.analysis.experimentalVsControl}</p>
          <p>Hypothesis assessment: {activeSaved.analysis.hypothesisAssessment}. {activeSaved.analysis.hypothesisRationale}</p>
          <p>{activeSaved.analysis.statisticalNotes}</p>
          <p>{activeSaved.analysis.uncertainty}</p>
          <h4>{activeSaved.analysis.report.title}</h4>
          <p>{activeSaved.analysis.report.summary}</p>
          <p>{activeSaved.analysis.report.results}</p>
          <p className="text-muted">{activeSaved.analysis.report.integrityStatement}</p>
        </Card>
      )}

      <Card title="Saved studies">
        {saved.length === 0 ? <p className="text-muted">No saved Copilot studies yet.</p> : (
          <ul className="item-list">
            {saved.map((item) => (
              <li key={item.id}>
                <button type="button" className="link-action" onClick={() => {
                  setActiveId(item.id);
                  setStudy(item.study);
                  setObjective(item.objective);
                  setResearchArea(item.researchArea);
                  setAccepted(item.acceptedParameters);
                }}>{item.study.researchTitle}</button>
                <span className="item-meta">{item.id}</span>
                <Button size="sm" variant="secondary" onClick={() => {
                  const copy = duplicateCopilotStudy(item);
                  setSaved(upsertCopilotStudy(copy));
                }}>Duplicate</Button>
                <Button size="sm" variant="ghost" onClick={() => setCompareId(item.id)}>Compare</Button>
              </li>
            ))}
          </ul>
        )}
        {activeSaved && compareSaved && activeSaved.id !== compareSaved.id && (
          <p>Comparing “{activeSaved.study.researchTitle}” with “{compareSaved.study.researchTitle}”.</p>
        )}
      </Card>

      {status?.administrator && (
        <Card title="Administrator configuration">
          <label>Daily limit USD<input value={adminDaily} onChange={(e) => setAdminDaily(e.target.value)} /></label>
          <label>Monthly limit USD<input value={adminMonthly} onChange={(e) => setAdminMonthly(e.target.value)} /></label>
          <Button onClick={() => saveCopilotAdminSettings({
            dailyLimitUsd: Number(adminDaily),
            monthlyLimitUsd: Number(adminMonthly),
          }).then(() => refreshStatus()).catch((err) => setError(err.message))}>Save limits</Button>
          <Button variant="secondary" onClick={() => getCopilotUsage().then((result) => setUsage(result.usage)).catch((err) => setError(err.message))}>Refresh usage dashboard</Button>
          {usage.length > 0 && (
            <ul className="item-list">
              {usage.slice(0, 12).map((row) => (
                <li key={String(row.request_id)}>
                  <span className="item-name">{String(row.purpose)} · {String(row.model)}</span>
                  <span className="item-meta">{String(row.status)} · actual {String(row.actual_usd)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
    </div>
  );
}
