import { useEffect, useMemo, useState } from 'react';
import { PageHeader } from '../components/ui/PageHeader';
import { Button } from '../components/ui/Button';
import { AboutThisTool } from '../components/ui/AboutThisTool';
import { OrganismPreview, Model3DSlot } from '../components/genomeFoundry/OrganismPreview';
import { HumanPathwayView } from '../components/genomeFoundry/HumanPathwayView';
import { DiseaseMechanismMap } from '../components/genomeFoundry/DiseaseMechanismMap';
import { InterventionComparison } from '../components/genomeFoundry/InterventionComparison';
import { COMPLEXITY_LABELS, PHENOTYPE_TRAITS, TRAIT_CATEGORY_LABELS } from '../genomeFoundry/data/traits';
import { getSpeciesObservation } from '../genomeFoundry/data/speciesNotes';
import { SNAPSHOT_RETRIEVED_ON, SNAPSHOT_VERSION } from '../genomeFoundry/data/library';
import {
  getLibraryOrganism,
  getLibraryOrganisms,
  getOrganismDossier,
  getRemoteStatus,
  loadChromosomeGenes,
  refreshRemoteStatus,
  searchGenes,
} from '../genomeFoundry/services/libraryService';
import { fetchProteinAndGo } from '../genomeFoundry/services/remoteApis';
import {
  addHypotheticalAnnotation,
  createSimulationState,
  redoSimulation,
  removeHypotheticalAnnotation,
  revertAllAnnotations,
  undoSimulation,
} from '../genomeFoundry/services/simulationLayer';
import { runComparativeAnalysis } from '../genomeFoundry/services/comparativeEngine';
import { assessPlausibility, finaliseAnalysis } from '../genomeFoundry/services/plausibilityEngine';
import {
  createSpecimenId,
  duplicateExperiment,
  loadFoundryExperiments,
  saveFoundryExperiments,
  upsertExperiment,
} from '../genomeFoundry/services/experimentPersistence';
import { buildFoundryReport, exportFoundryReportJson, exportFoundryReportPdf } from '../genomeFoundry/services/reportExport';
import { listDiseaseCases, searchHumanDisease, type DiseaseSearchHit } from '../genomeFoundry/services/diseaseExplorer';
import { CLINICAL_DISCLAIMER, DISEASE_CLASS_LABELS } from '../genomeFoundry/data/humanDiseases';
import { getCatalogueCase, investigationFor } from '../genomeFoundry/data/diseaseCatalogue';
import { retrievePublicDiseaseEvidence, type RetrievedSourceRecord } from '../genomeFoundry/services/publicDiseaseSources';
import { DEFAULT_ENVIRONMENT } from '../genomeFoundry/services/interventionModel';
import type { EnvironmentalFactor } from '../genomeFoundry/types';
import type {
  AnalysisBundle,
  DiseaseSearchField,
  FoundryExperiment,
  GeneFunctionAnnotation,
  GeneRecord,
  HypotheticalChangeKind,
  RemoteStatus,
  SelectedTrait,
  SimulationState,
  TraitCategory,
  ViewingAngle,
} from '../genomeFoundry/types';
import '../genomeFoundry/genomeFoundry.css';

const CATEGORIES = Object.keys(TRAIT_CATEGORY_LABELS) as TraitCategory[];
const CHANGE_KINDS: HypotheticalChangeKind[] = [
  'expression-increase-hypothesis',
  'expression-decrease-hypothesis',
  'loss-of-function-hypothesis',
  'regulatory-uncertainty',
];

const HUMAN_CHANGE_KINDS: HypotheticalChangeKind[] = [
  ...CHANGE_KINDS,
  'restoration-of-function-hypothesis',
  'epigenetic-mechanism-hypothesis',
  'downstream-effect-hypothesis',
];

function emptyAnalysis(): AnalysisBundle {
  return {
    generatedAt: new Date().toISOString(),
    dataMode: 'demonstration',
    findings: [],
    assessments: [],
    limitations: ['Run comparative analysis after selecting characteristics.'],
    references: [],
  };
}

export function GenomeFoundryPage() {
  const organisms = useMemo(() => getLibraryOrganisms(), []);
  const [query, setQuery] = useState('');
  const [baseId, setBaseId] = useState(organisms[0]?.id ?? '');
  const [comparisonId, setComparisonId] = useState('');
  const [chromosome, setChromosome] = useState(organisms[0]?.chromosomes[0]?.name ?? '');
  const [geneQuery, setGeneQuery] = useState('');
  const [genes, setGenes] = useState<GeneRecord[]>([]);
  const [geneNote, setGeneNote] = useState('Select a chromosome to load annotated regions.');
  const [selectedGene, setSelectedGene] = useState<GeneRecord | null>(null);
  const [functionAnn, setFunctionAnn] = useState<GeneFunctionAnnotation | null>(null);
  const [traits, setTraits] = useState<SelectedTrait[]>([]);
  const [angle, setAngle] = useState<ViewingAngle>('lateral');
  const [compareView, setCompareView] = useState(true);
  const [show3dSlot, setShow3dSlot] = useState(false);
  const [simulation, setSimulation] = useState<SimulationState>(() => createSimulationState(organisms[0]?.id ?? ''));
  const [changeKind, setChangeKind] = useState<HypotheticalChangeKind>('regulatory-uncertainty');
  const [annotationNote, setAnnotationNote] = useState('');
  const [analysis, setAnalysis] = useState<AnalysisBundle>(emptyAnalysis);
  const [status, setStatus] = useState<RemoteStatus>(getRemoteStatus());
  const [forceDemo, setForceDemo] = useState(false);
  const [experiments, setExperiments] = useState<FoundryExperiment[]>(() => loadFoundryExperiments());
  const [activeExperimentId, setActiveExperimentId] = useState<string | null>(null);
  const [experimentName, setExperimentName] = useState('Untitled Foundry experiment');
  const [notes, setNotes] = useState('');
  const [objective, setObjective] = useState('Investigate whether selected characteristics have documented comparative support.');
  const [log, setLog] = useState<string[]>(['Genome Foundry workspace opened. Reference genomes remain immutable.']);
  const [busy, setBusy] = useState(false);
  const [persistMessage, setPersistMessage] = useState<string | null>(null);
  const [leftTab, setLeftTab] = useState<'library' | 'chromosomes' | 'experiments'>('library');
  const [centreTab, setCentreTab] = useState<'genome' | 'disease' | 'compare' | 'analysis' | 'report'>('genome');
  const [restoreExperiment, setRestoreExperiment] = useState<FoundryExperiment | null>(null);
  const [diseaseField, setDiseaseField] = useState<DiseaseSearchField>('condition');
  const [diseaseQuery, setDiseaseQuery] = useState('cystic fibrosis');
  const [diseaseHit, setDiseaseHit] = useState<DiseaseSearchHit | null>(null);
  const [selectedCaseId, setSelectedCaseId] = useState<string | null>(null);
  const [compareExperimentId, setCompareExperimentId] = useState('');
  const [environment, setEnvironment] = useState<EnvironmentalFactor[]>(DEFAULT_ENVIRONMENT);
  const [publicEvidence, setPublicEvidence] = useState<RetrievedSourceRecord[]>([]);
  const [catalogueFilter, setCatalogueFilter] = useState('');
  const isHuman = baseId === 'GF-HSAP';
  const selectedCase = selectedCaseId ? getCatalogueCase(selectedCaseId) ?? null : diseaseHit?.caseStudy ?? null;
  const activeChangeKinds = isHuman ? HUMAN_CHANGE_KINDS : CHANGE_KINDS;

  const filteredOrganisms = useMemo(() => getLibraryOrganisms(query), [query]);
  const base = getLibraryOrganism(baseId) ?? organisms[0];
  const comparison = comparisonId ? getLibraryOrganism(comparisonId) ?? null : null;
  const dossier = base ? getOrganismDossier(base.id) : null;
  const observation = base ? getSpeciesObservation(base.id) : undefined;
  const selectedChr = base?.chromosomes.find((item) => item.name === chromosome) ?? base?.chromosomes[0];

  const appendLog = (line: string) => setLog((current) => [`${new Date().toLocaleTimeString()} — ${line}`, ...current].slice(0, 40));

  useEffect(() => {
    void refreshRemoteStatus(forceDemo).then(setStatus);
  }, [forceDemo]);

  useEffect(() => {
    if (!base) return;
    if (restoreExperiment && restoreExperiment.baseOrganismId === base.id) {
      setSimulation({
        organismId: base.id,
        annotations: restoreExperiment.hypotheticalModifications,
        history: [],
        future: [],
      });
      const restoredChr = restoreExperiment.hypotheticalModifications.find((item) => item.chromosome)?.chromosome;
      setChromosome(restoredChr ?? base.chromosomes[0]?.name ?? '');
      setSelectedGene(null);
      setFunctionAnn(null);
      return;
    }
    setSimulation(createSimulationState(base.id));
    setChromosome(base.chromosomes[0]?.name ?? '');
    setSelectedGene(null);
    setFunctionAnn(null);
    if (base.id !== 'GF-HSAP') {
      setCentreTab((tab) => (tab === 'disease' ? 'genome' : tab));
      setChangeKind((kind) => (HUMAN_CHANGE_KINDS.includes(kind) && !CHANGE_KINDS.includes(kind) ? 'regulatory-uncertainty' : kind));
    }
  }, [base?.id, restoreExperiment]);

  useEffect(() => {
    if (!base || !selectedChr) return;
    if (geneQuery.trim()) return;
    let cancelled = false;
    const start = 1;
    const end = Math.min(selectedChr.length, 1_500_000);
    setGeneNote('Loading annotated regions…');
    void loadChromosomeGenes(base, selectedChr.name, start, end).then((result) => {
      if (cancelled) return;
      setGenes(result.genes);
      setGeneNote(`${result.source}. ${result.assemblyNote ?? ''} Showing ${result.genes.length} retrieved gene record(s) for chromosome ${selectedChr.name}. Search to inspect genes outside this window.`);
    });
    return () => {
      cancelled = true;
    };
  }, [base?.id, selectedChr?.name, status.mode, geneQuery]);

  useEffect(() => {
    if (!base) return;
    if (!geneQuery.trim()) return;
    let cancelled = false;
    setGenes([]);
    setGeneNote(`Searching for “${geneQuery.trim()}”…`);
    const handle = window.setTimeout(() => {
      void searchGenes(base, geneQuery).then((rows) => {
        if (cancelled) return;
        setGenes(rows);
        setGeneNote(`Search returned ${rows.length} gene record(s) across the reference assembly.`);
      });
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(handle);
    };
  }, [geneQuery, base?.id, status.mode]);

  useEffect(() => {
    if (!selectedGene || !base || status.mode === 'demonstration') {
      setFunctionAnn(null);
      return;
    }
    void fetchProteinAndGo(base.taxonId, selectedGene.symbol).then(setFunctionAnn);
  }, [selectedGene?.geneId, base?.taxonId, status.mode]);

  if (!base) {
    return <p>Reference organism library is empty. No genomic records were fabricated.</p>;
  }

  const selectGene = (gene: GeneRecord) => {
    setSelectedGene(gene);
    if (gene.chromosome) setChromosome(gene.chromosome);
  };

  const toggleTrait = (traitId: string) => {
    setTraits((current) => {
      const exists = current.find((item) => item.traitId === traitId);
      if (exists) return current.filter((item) => item.traitId !== traitId);
      return [...current, { traitId, expression: 0.7 }];
    });
  };

  const setExpression = (traitId: string, expression: number) => {
    setTraits((current) => current.map((item) => (item.traitId === traitId ? { ...item, expression } : item)));
  };

  const runAnalysis = async () => {
    setBusy(true);
    try {
      const comparative = await runComparativeAnalysis({
        base,
        comparison,
        traits,
        dataMode: status.mode,
      });
      const assessments = assessPlausibility({ base, comparison, traits, findings: comparative.findings });
      const bundle = finaliseAnalysis(
        {
          generatedAt: new Date().toISOString(),
          dataMode: status.mode,
          findings: comparative.findings,
          assessments,
          references: comparative.references,
          limitations: comparative.limitations,
        },
        base,
        comparison,
      );
      setAnalysis(bundle);
      setCentreTab('analysis');
      appendLog(`Comparative analysis completed in ${status.mode} mode with ${bundle.findings.length} finding(s).`);
    } catch (error) {
      appendLog(`Analysis failed: ${error instanceof Error ? error.message : 'unknown error'}`);
    } finally {
      setBusy(false);
    }
  };

  const addAnnotation = () => {
    if (!selectedGene) return;
    const next = addHypotheticalAnnotation(simulation, base, selectedGene, changeKind, annotationNote);
    setSimulation(next);
    appendLog(`Simulated annotation added on ${selectedGene.symbol}. Reference genome unchanged.`);
  };

  const currentExperiment = (): FoundryExperiment => {
    const now = new Date().toISOString();
    const existing = experiments.find((item) => item.id === activeExperimentId);
    return {
      id: existing?.id ?? `GF-EXP-${Date.now().toString(36).toUpperCase()}`,
      specimenId: existing?.specimenId ?? createSpecimenId(),
      name: experimentName.trim() || 'Untitled Foundry experiment',
      baseOrganismId: base.id,
      comparisonOrganismId: comparison?.id ?? null,
      referenceGenomeVersion: base.assembly.assemblyName,
      referenceAssemblyAccession: base.assembly.accession,
      desiredCharacteristics: traits,
      hypotheticalModifications: simulation.annotations,
      comparativeFindings: analysis.findings,
      plausibilityAssessment: analysis.assessments,
      visualPreview: {
        label: 'Speculative visual hypothesis',
        viewingAngle: angle,
        speculative: true,
      },
      scientificReferences: analysis.references,
      researchNotes: notes,
      selectedConditionId: isHuman ? selectedCase?.id ?? null : null,
      diseaseSearchQuery: isHuman ? diseaseQuery : undefined,
      researchQuestions: isHuman ? selectedCase?.researchQuestions ?? [] : undefined,
      environmentalFactors: isHuman ? environment : undefined,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
      version: existing?.version ?? 1,
      versionHistory: existing?.versionHistory ?? [],
    };
  };

  const saveExperiment = () => {
    const experiment = currentExperiment();
    const next = upsertExperiment(experiments, experiment);
    const result = saveFoundryExperiments(next);
    setExperiments(next);
    setActiveExperimentId(next.find((item) => item.specimenId === experiment.specimenId)?.id ?? experiment.id);
    setPersistMessage(result.ok ? 'Experiment saved in this browser.' : result.error ?? 'Save failed.');
    appendLog(result.ok ? `Saved experiment ${experiment.name}.` : 'Experiment save failed.');
  };

  const loadExperiment = (experiment: FoundryExperiment) => {
    setRestoreExperiment(experiment);
    setActiveExperimentId(experiment.id);
    setExperimentName(experiment.name);
    setComparisonId(experiment.comparisonOrganismId ?? '');
    setTraits(experiment.desiredCharacteristics);
    setNotes(experiment.researchNotes);
    setSelectedCaseId(experiment.selectedConditionId ?? null);
    setDiseaseQuery(experiment.diseaseSearchQuery ?? '');
    setEnvironment(experiment.environmentalFactors ?? DEFAULT_ENVIRONMENT);
    setAngle(experiment.visualPreview.viewingAngle);
    setSimulation({
      organismId: experiment.baseOrganismId,
      annotations: experiment.hypotheticalModifications,
      history: [],
      future: [],
    });
    if (experiment.baseOrganismId !== baseId) {
      setBaseId(experiment.baseOrganismId);
    } else {
      setSimulation({
        organismId: experiment.baseOrganismId,
        annotations: experiment.hypotheticalModifications,
        history: [],
        future: [],
      });
      const restoredChr = experiment.hypotheticalModifications.find((item) => item.chromosome)?.chromosome;
      if (restoredChr) setChromosome(restoredChr);
    }
    setAnalysis({
      generatedAt: experiment.updatedAt,
      dataMode: status.mode,
      findings: experiment.comparativeFindings,
      assessments: experiment.plausibilityAssessment,
      limitations: ['Loaded from a saved experiment. Re-run analysis to refresh live lookups.'],
      references: experiment.scientificReferences,
    });
    appendLog(`Loaded experiment ${experiment.name} (${experiment.specimenId}).`);
  };

  const exportReport = (format: 'json' | 'pdf') => {
    const report = buildFoundryReport({
      objective,
      organism: base,
      traits,
      analysis,
      experiment: experiments.find((item) => item.id === activeExperimentId) ?? currentExperiment(),
    });
    if (format === 'json') exportFoundryReportJson(report);
    else exportFoundryReportPdf(report);
    appendLog(`Exported ${format.toUpperCase()} research report.`);
  };

  return (
    <div className="gf-page">
      <PageHeader
        title="Genome Foundry"
        subtitle="Computational genomics and speculative organism modelling — reference data, documented mechanisms, and labelled hypotheses are kept separate."
        actions={
          <div className="gf-header-actions">
            <Button variant="secondary" size="sm" onClick={() => setForceDemo((value) => !value)}>
              {forceDemo ? 'Leave demonstration mode' : 'Use demonstration mode'}
            </Button>
            <Button variant="primary" size="sm" onClick={() => void runAnalysis()} disabled={busy}>
              {busy ? 'Analysing…' : 'Run comparative analysis'}
            </Button>
          </div>
        }
      />

      <AboutThisTool
        title="Understanding Genome Foundry"
        whatIsThis="A computational workstation for public reference genomes, documented trait mechanisms, and hypothetical phenotype modelling."
        whyUseIt="Inspect real assemblies, compare species context, and record uncertainty before treating a visual hypothesis as biology."
        whatCanILearn="Which records are established genomic information, which associations are literature-supported, and where evidence is insufficient."
        caveat="This division does not provide gene-editing instructions, synthesis-ready genomes, or validated engineering recommendations. Visual previews are speculative."
      />

      <div className={`gf-status gf-status-${status.mode}`} role="status">
        <strong>{status.mode === 'demonstration' ? 'Demonstration mode' : status.mode === 'live' ? 'Live public databases' : 'Partial remote access'}</strong>
        <span>{status.message}</span>
        <span className="text-muted">Snapshot {SNAPSHOT_VERSION} · retrieved {SNAPSHOT_RETRIEVED_ON}</span>
      </div>

      <div className="gf-workstation">
        <aside className="gf-left" aria-label="Organism library and navigation">
          <div className="gf-tabs" role="tablist">
            {(['library', 'chromosomes', 'experiments'] as const).map((tab) => (
              <button key={tab} type="button" role="tab" aria-selected={leftTab === tab} className={leftTab === tab ? 'active' : ''} onClick={() => setLeftTab(tab)}>
                {tab}
              </button>
            ))}
          </div>
          {leftTab === 'library' && (
            <div>
              <label className="gf-label" htmlFor="gf-org-search">Search organisms</label>
              <input id="gf-org-search" className="search-input" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Name, taxon, assembly…" />
              <ul className="gf-org-list">
                {filteredOrganisms.map((organism) => (
                  <li key={organism.id}>
                    <button type="button" className={organism.id === base.id ? 'active' : ''} onClick={() => { setRestoreExperiment(null); setBaseId(organism.id); }}>
                      <strong>{organism.commonName}</strong>
                      <em>{organism.scientificName}</em>
                      <span>{organism.assembly.assemblyName}</span>
                    </button>
                  </li>
                ))}
              </ul>
              <label className="gf-label" htmlFor="gf-compare">Comparison organism</label>
              <select id="gf-compare" value={comparisonId} onChange={(event) => setComparisonId(event.target.value)}>
                <option value="">None</option>
                {organisms.filter((organism) => organism.id !== base.id).map((organism) => (
                  <option key={organism.id} value={organism.id}>{organism.scientificName}</option>
                ))}
              </select>
            </div>
          )}
          {leftTab === 'chromosomes' && (
            <div>
              <p className="text-muted">{base.assembly.assemblyName} · {base.chromosomes.length} assembled chromosome records</p>
              <div className="gf-chr-grid">
                {base.chromosomes.map((item) => (
                  <button key={item.name} type="button" className={item.name === selectedChr?.name ? 'active' : ''} onClick={() => { setChromosome(item.name); setCentreTab('genome'); }}>
                    {item.name}
                  </button>
                ))}
              </div>
            </div>
          )}
          {leftTab === 'experiments' && (
            <div>
              {experiments.length === 0 && <p className="text-muted">No saved Foundry experiments in this browser.</p>}
              <ul className="gf-exp-list">
                {experiments.map((experiment) => (
                  <li key={experiment.id}>
                    <button type="button" onClick={() => loadExperiment(experiment)}>
                      <strong>{experiment.name}</strong>
                      <span>{experiment.specimenId}</span>
                    </button>
                    <Button size="sm" variant="secondary" onClick={() => {
                      const copy = duplicateExperiment(experiment);
                      const next = [copy, ...experiments];
                      saveFoundryExperiments(next);
                      setExperiments(next);
                    }}>Duplicate</Button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </aside>

        <section className="gf-centre" aria-label="Genome exploration and analysis">
          <div className="gf-tabs" role="tablist">
            {(isHuman ? (['genome', 'disease', 'compare', 'analysis', 'report'] as const) : (['genome', 'compare', 'analysis', 'report'] as const)).map((tab) => (
              <button key={tab} type="button" role="tab" aria-selected={centreTab === tab} className={centreTab === tab ? 'active' : ''} onClick={() => setCentreTab(tab)}>
                {tab}
              </button>
            ))}
          </div>

          {centreTab === 'genome' && (
            <div className="gf-panel">
              <h2>{base.scientificName}</h2>
              <p className="gf-kicker">Established genomic information · immutable reference</p>
              <dl className="gf-dl">
                <div><dt>Taxon</dt><dd>{base.taxonId}</dd></div>
                <div><dt>Assembly</dt><dd>{base.assembly.assemblyName} · {base.assembly.accession}</dd></div>
                <div><dt>Annotation</dt><dd>{base.assembly.annotationName ?? 'Not reported'} · {base.assembly.annotationReleaseDate ?? 'date not reported'}</dd></div>
                <div><dt>Retrieved</dt><dd>{base.retrievedOn}</dd></div>
              </dl>
              {base.ensemblAssembly?.assemblyName && base.ensemblAssembly.assemblyName !== base.assembly.assemblyName && (
                <p className="gf-warn">Ensembl assembly {base.ensemblAssembly.assemblyName} differs from the NCBI reference and is not used as the primary coordinate system.</p>
              )}
              {!base.ensemblSpecies && <p className="gf-warn">{base.ensemblAssembly?.note}</p>}
              {selectedChr && (
                <div className="gf-chr-map" aria-label={`Chromosome ${selectedChr.name} map`}>
                  <div className="gf-chr-track">
                    {genes.filter((gene) => gene.start && gene.end && selectedChr.length).map((gene) => (
                      <button
                        key={gene.geneId}
                        type="button"
                        className="gf-gene-tick"
                        style={{ left: `${Math.min(98, ((gene.start ?? 0) / selectedChr.length) * 100)}%` }}
                        title={`${gene.symbol} ${gene.start}–${gene.end}`}
                        onClick={() => selectGene(gene)}
                      />
                    ))}
                    {simulation.annotations.filter((item) => item.chromosome === selectedChr.name).map((item) => (
                      <span key={item.id} className="gf-sim-tick" title={`Simulated annotation: ${item.symbol}`} />
                    ))}
                  </div>
                  <p>{selectedChr.name} · {selectedChr.refseq} · {selectedChr.length.toLocaleString()} bp · GC {selectedChr.gcPercent ?? 'not reported'}%</p>
                </div>
              )}
              <label className="gf-label" htmlFor="gf-gene-search">Search annotated genes</label>
              <input id="gf-gene-search" className="search-input" value={geneQuery} onChange={(event) => setGeneQuery(event.target.value)} placeholder="Symbol, name or Gene ID" />
              <p className="text-muted">{geneNote}</p>
              <div className="gf-gene-table-wrap">
                <table className="gf-gene-table">
                  <thead>
                    <tr><th>Symbol</th><th>Gene ID</th><th>Location</th><th>Source</th></tr>
                  </thead>
                  <tbody>
                    {genes.map((gene) => (
                      <tr key={gene.geneId} className={selectedGene?.geneId === gene.geneId ? 'active' : ''} onClick={() => selectGene(gene)}>
                        <td>{gene.symbol}</td>
                        <td>{gene.geneId}</td>
                        <td>{gene.chromosome ?? '—'} {gene.start && gene.end ? `${gene.start}–${gene.end}` : ''}</td>
                        <td>{gene.liveLookup ? 'Live lookup' : 'Snapshot'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {selectedGene && (
                <div className="gf-gene-detail">
                  <h3>{selectedGene.symbol}</h3>
                  <p>{selectedGene.description ?? 'No description retrieved.'}</p>
                  <p className="text-muted">{selectedGene.source} · retrieved {selectedGene.retrievedOn}</p>
                  {functionAnn ? (
                    <div>
                      <p><strong>{functionAnn.proteinName ?? selectedGene.symbol}</strong> · UniProt {functionAnn.uniprotAccession}</p>
                      <p>{functionAnn.functionText ?? 'UniProt function text was not retrieved.'}</p>
                      <ul>{functionAnn.goTerms.map((term) => <li key={term.id}>{term.id} {term.name}</li>)}</ul>
                    </div>
                  ) : (
                    <p className="text-muted">Protein and GO annotations are loaded from UniProt and QuickGO when live access is available. Demonstration mode does not invent functional text.</p>
                  )}
                  <div className="gf-sim-form">
                    <p className="gf-kicker">Simulated experimental annotation — not a sequence edit</p>
                    <select value={changeKind} onChange={(event) => setChangeKind(event.target.value as HypotheticalChangeKind)} aria-label="Hypothetical annotation type">
                      {activeChangeKinds.map((kind) => <option key={kind} value={kind}>{kind.replaceAll('-', ' ')}</option>)}
                    </select>
                    <input value={annotationNote} onChange={(event) => setAnnotationNote(event.target.value)} placeholder="Research note for this hypothesis" />
                    <Button size="sm" onClick={addAnnotation}>Add hypothetical annotation</Button>
                  </div>
                </div>
              )}
                <div className="gf-sim-list">
                <h3>Hypothetical modifications</h3>
                <p className="text-muted">The reference genome remains immutable. Listed items are simulated experimental annotations only.</p>
                {simulation.annotations.length === 0 && <p className="text-muted">No simulated annotations are active.</p>}
                {simulation.annotations.map((item) => (
                  <div key={item.id} className="gf-sim-item">
                    <span>Simulated annotation · {item.symbol} · {item.kind.replaceAll('-', ' ')}</span>
                    <Button size="sm" variant="ghost" onClick={() => setSimulation(removeHypotheticalAnnotation(simulation, item.id))}>Remove</Button>
                  </div>
                ))}
                <div className="gf-row">
                  <Button size="sm" variant="secondary" onClick={() => setSimulation(undoSimulation(simulation))} disabled={!simulation.history.length}>Undo</Button>
                  <Button size="sm" variant="secondary" onClick={() => setSimulation(redoSimulation(simulation))} disabled={!simulation.future.length}>Redo</Button>
                  <Button size="sm" variant="secondary" onClick={() => setSimulation(revertAllAnnotations(simulation))} disabled={!simulation.annotations.length}>Revert all</Button>
                </div>
              </div>
            </div>
          )}

          {centreTab === 'disease' && isHuman && (
            <div className="gf-panel">
              <h2>Human Disease Genetics</h2>
              <p className="gf-warn">{CLINICAL_DISCLAIMER}</p>
              <div className="gf-row">
                <label>
                  Search by
                  <select value={diseaseField} onChange={(event) => setDiseaseField(event.target.value as DiseaseSearchField)} aria-label="Disease search field">
                    <option value="condition">Disease or disorder</option>
                    <option value="gene">Gene symbol</option>
                    <option value="chromosome">Chromosome</option>
                    <option value="variant">Genetic variant</option>
                    <option value="gene-id">NCBI Gene ID</option>
                  </select>
                </label>
                <label>
                  Query
                  <input value={diseaseQuery} onChange={(event) => setDiseaseQuery(event.target.value)} placeholder="Condition, gene, chromosome, variant or Gene ID" />
                </label>
                <Button size="sm" onClick={() => {
                  void searchHumanDisease({ organism: base, field: diseaseField, query: diseaseQuery, dataMode: status.mode }).then((hit) => {
                    setDiseaseHit(hit);
                    setSelectedCaseId(hit.caseStudy?.id ?? null);
                    appendLog(`Human disease search completed for ${diseaseQuery || 'the case library'}.`);
                  });
                }}>Search disease evidence</Button>
              </div>
              <label className="gf-label" htmlFor="gf-catalogue-filter">Filter catalogue</label>
              <input id="gf-catalogue-filter" value={catalogueFilter} onChange={(event) => setCatalogueFilter(event.target.value)} placeholder="Filter by condition name or group" />
              <div className="gf-case-list">
                {listDiseaseCases().filter((study) => {
                  const hay = `${study.name} ${study.aliases.join(' ')} ${investigationFor(study).group}`.toLowerCase();
                  return !catalogueFilter.trim() || hay.includes(catalogueFilter.trim().toLowerCase());
                }).map((study) => (
                  <button key={study.id} type="button" className={selectedCase?.id === study.id ? 'active' : ''} onClick={() => setSelectedCaseId(study.id)}>
                    <strong>{study.name}</strong>
                    <span>{DISEASE_CLASS_LABELS[study.diseaseClass]}</span>
                  </button>
                ))}
              </div>
              {selectedCase && (
                <article className="gf-finding">
                  <header>
                    <strong>{selectedCase.name}</strong>
                    <span className={`gf-cat gf-cat-${selectedCase.evidenceCategory}`}>{selectedCase.evidenceCategory.replaceAll('-', ' ')}</span>
                  </header>
                  <p>{DISEASE_CLASS_LABELS[selectedCase.diseaseClass]}</p>
                  <p><strong>Inheritance.</strong> {selectedCase.inheritance}</p>
                  <p><strong>Documented mechanism.</strong> {selectedCase.mechanism}</p>
                  <p><strong>Pathway.</strong> {selectedCase.pathway}</p>
                  <p className="text-muted">{selectedCase.evidenceNote}</p>
                  <p><strong>Origin class.</strong> {investigationFor(selectedCase).originClass}</p>
                  <p><strong>Causative genes.</strong> {investigationFor(selectedCase).causativeGenes.map((gene) => `${gene.symbol} (${gene.relation})`).join(', ') || 'None established'}</p>
                  <p><strong>Susceptibility or association genes.</strong> {investigationFor(selectedCase).susceptibilityGenes.map((gene) => `${gene.symbol} (${gene.relation})`).join(', ') || 'None listed'}</p>
                  <p><strong>Immune involvement.</strong> {investigationFor(selectedCase).immuneInvolvement.join(' ') || 'Not specifically catalogued'}</p>
                  <p><strong>Environmental triggers.</strong> {investigationFor(selectedCase).environmentalTriggers.join(', ') || 'None catalogued as established triggers'}</p>
                  <ul>{selectedCase.references.map((ref) => <li key={ref.url}><a href={ref.url} target="_blank" rel="noreferrer">{ref.label}</a></li>)}</ul>
                  <Button size="sm" variant="secondary" onClick={() => {
                    void retrievePublicDiseaseEvidence(selectedCase.name, status.mode).then(setPublicEvidence);
                  }}>Retrieve public database records</Button>
                </article>
              )}
              {publicEvidence.length > 0 && (
                <div>
                  <h3>Public database records</h3>
                  {publicEvidence.map((record) => (
                    <article key={`${record.database}-${record.identifier}`} className="gf-finding">
                      <strong>{record.database}: {record.title}</strong>
                      <p>{record.identifier} · retrieved {record.retrievedOn} · {record.databaseVersion}</p>
                      <p className="text-muted">{record.summary}</p>
                      <a href={record.url} target="_blank" rel="noreferrer">Source record</a>
                    </article>
                  ))}
                </div>
              )}
              {diseaseHit && (
                <div>
                  <h3>Retrieved evidence</h3>
                  <p>Genes: {diseaseHit.genes.map((gene) => `${gene.symbol} (${gene.geneId}, chr ${gene.chromosome})`).join('; ') || 'none retrieved'}</p>
                  {diseaseHit.clinGen.map((gene) => gene && (
                    <p key={gene.hgncId}>ClinGen {gene.symbol}: {gene.location}; GRCh38 {gene.grch38}; validity curation {gene.hasValidity ? 'present' : 'not flagged'}; dosage {gene.hasDosage ? 'present' : 'not flagged'}. <a href={gene.url} target="_blank" rel="noreferrer">ClinGen record</a></p>
                  ))}
                  {diseaseHit.clinVar.map((record) => (
                    <article key={record.uid} className="gf-finding">
                      <strong>{record.title}</strong>
                      <p>{record.accession} · {record.classification} · {record.reviewStatus}</p>
                      <p className="text-muted">{record.traits.join('; ') || 'Trait not reported'}</p>
                      <a href={record.url} target="_blank" rel="noreferrer">ClinVar record</a>
                    </article>
                  ))}
                  <ul>{diseaseHit.notes.map((note) => <li key={note}>{note}</li>)}</ul>
                </div>
              )}
              <HumanPathwayView study={selectedCase} annotations={simulation.annotations} />
              {selectedCase && <DiseaseMechanismMap study={selectedCase} />}
              <fieldset className="gf-trait-group">
                <legend>Environmental variables</legend>
                <p className="text-muted">These are physiological or exposure factors, not genetic mutations.</p>
                {environment.map((factor) => (
                  <label key={factor.id} className="checkbox-label">
                    <input
                      type="checkbox"
                      checked={factor.active}
                      onChange={(event) => setEnvironment((current) => current.map((item) => item.id === factor.id ? { ...item, active: event.target.checked } : item))}
                    />
                    {factor.label}
                  </label>
                ))}
              </fieldset>
              {selectedCase && <InterventionComparison study={selectedCase} annotations={simulation.annotations} environment={environment} />}
            </div>
          )}

          {centreTab === 'compare' && (
            <div className="gf-panel">
              <h2>Reference versus experimental model</h2>
              <p>The left record is the immutable reference. The right record lists only simulated annotations.</p>
              <div className="gf-compare-grid">
                <div>
                  <h3>Unchanged reference</h3>
                  <p>{base.assembly.assemblyName} · {base.seedGenes.length} snapshot seed genes</p>
                  <ul>{base.seedGenes.map((gene) => <li key={gene.geneId}>{gene.symbol} · chr {gene.chromosome}</li>)}</ul>
                </div>
                <div>
                  <h3>Experimental model</h3>
                  <p>{simulation.annotations.length} simulated annotation(s)</p>
                  <ul>{simulation.annotations.map((item) => <li key={item.id}>{item.symbol}: {item.note}</li>)}</ul>
                </div>
              </div>
              {experiments.length > 1 && (
                <div>
                  <h3>Compare saved experiments</h3>
                  <select value={compareExperimentId} onChange={(event) => setCompareExperimentId(event.target.value)} aria-label="Experiment to compare">
                    <option value="">Select a saved experiment</option>
                    {experiments.map((experiment) => <option key={experiment.id} value={experiment.id}>{experiment.name} · {experiment.specimenId}</option>)}
                  </select>
                  {compareExperimentId && (() => {
                    const other = experiments.find((experiment) => experiment.id === compareExperimentId);
                    if (!other) return null;
                    return (
                      <div className="gf-compare-grid">
                        <p>Current: {experimentName}; condition {selectedCase?.name ?? 'none'}; annotations {simulation.annotations.length}</p>
                        <p>Saved: {other.name}; condition {other.selectedConditionId ? getCatalogueCase(other.selectedConditionId)?.name ?? other.selectedConditionId : 'none'}; annotations {other.hypotheticalModifications.length}</p>
                      </div>
                    );
                  })()}
                </div>
              )}
              {comparison && dossier && (
                <div>
                  <h3>Cross-species context</h3>
                  {dossier.related.filter((item) => item.id === comparison.id).map((item) => (
                    <p key={item.id}>{comparison.scientificName} shares {item.sharedRanks.join('; ') || 'no retrieved ranks'}.</p>
                  ))}
                </div>
              )}
            </div>
          )}

          {centreTab === 'analysis' && (
            <div className="gf-panel">
              <h2>Comparative findings</h2>
              {analysis.findings.length === 0 && <p className="text-muted">No analysis has been run in this session.</p>}
              {analysis.findings.map((finding) => (
                <article key={finding.id} className="gf-finding">
                  <header>
                    <strong>{finding.title}</strong>
                    <span className={`gf-cat gf-cat-${finding.category}`}>{finding.category.replaceAll('-', ' ')}</span>
                  </header>
                  <p>{finding.detail}</p>
                  <p className="gf-kicker">{finding.layer.replaceAll('-', ' ')}</p>
                  {finding.orthology.map((item) => (
                    <p key={item.querySymbol} className="text-muted">{item.interpretation}</p>
                  ))}
                </article>
              ))}
            </div>
          )}

          {centreTab === 'report' && (
            <div className="gf-panel">
              <h2>Research reporting</h2>
              <label className="gf-label" htmlFor="gf-objective">Research objective</label>
              <textarea id="gf-objective" value={objective} onChange={(event) => setObjective(event.target.value)} rows={3} />
              <label className="gf-label" htmlFor="gf-notes">Research notes</label>
              <textarea id="gf-notes" value={notes} onChange={(event) => setNotes(event.target.value)} rows={4} />
              <div className="gf-row">
                <Button onClick={() => exportReport('json')}>Export JSON</Button>
                <Button variant="secondary" onClick={() => exportReport('pdf')}>Export PDF</Button>
              </div>
              <p className="text-muted">Exports contain research annotations and simulation results, not executable biological engineering designs.</p>
            </div>
          )}
        </section>

        <aside className="gf-right" aria-label="Phenotype preview and plausibility">
          <div className="gf-preview-toolbar">
            <label>
              Angle
              <select value={angle} onChange={(event) => setAngle(event.target.value as ViewingAngle)}>
                <option value="lateral">Lateral</option>
                <option value="dorsal">Dorsal</option>
                <option value="ventral">Ventral</option>
              </select>
            </label>
            <label className="checkbox-label">
              <input type="checkbox" checked={compareView} onChange={(event) => setCompareView(event.target.checked)} />
              Side-by-side
            </label>
            <Button size="sm" variant="ghost" onClick={() => setShow3dSlot((value) => !value)}>
              {show3dSlot ? 'Hide 3D architecture' : 'Show 3D architecture'}
            </Button>
          </div>
          <OrganismPreview organism={base} traits={[]} angle={angle} speculative={false} title="Reference organism" />
          {compareView && <OrganismPreview organism={base} traits={traits} angle={angle} speculative title="Hypothetical modified organism" />}
          {show3dSlot && <Model3DSlot organism={base} />}
          {isHuman && <HumanPathwayView study={selectedCase} annotations={simulation.annotations} />}

          <h3>Desired phenotype</h3>
          {CATEGORIES.map((category) => (
            <fieldset key={category} className="gf-trait-group">
              <legend>{TRAIT_CATEGORY_LABELS[category]}</legend>
              {PHENOTYPE_TRAITS.filter((trait) => trait.category === category).map((trait) => {
                const selected = traits.find((item) => item.traitId === trait.id);
                return (
                  <div key={trait.id} className="gf-trait">
                    <label className="checkbox-label">
                      <input type="checkbox" checked={Boolean(selected)} onChange={() => toggleTrait(trait.id)} />
                      {trait.label}
                    </label>
                    <span className="gf-complexity">{COMPLEXITY_LABELS[trait.complexity]}</span>
                    <span className="gf-complexity">
                      {trait.nativeOrganismIds.includes(base.id)
                        ? 'Recorded as a native characteristic of the selected organism'
                        : 'Not recorded as native to the selected organism — selection is a hypothesis'}
                    </span>
                    {selected && (
                      <label>
                        Visual expression {selected.expression.toFixed(2)}
                        <input type="range" min="0" max="1" step="0.05" value={selected.expression} onChange={(event) => setExpression(trait.id, Number(event.target.value))} />
                      </label>
                    )}
                  </div>
                );
              })}
            </fieldset>
          ))}

          <h3>Plausibility</h3>
          {analysis.assessments.length === 0 && <p className="text-muted">Run analysis to populate qualitative assessments. No numerical compatibility score is used.</p>}
          {analysis.assessments.map((item) => (
            <article key={item.traitId} className="gf-assess">
              <strong>{item.traitLabel}</strong>
              <span className={`gf-cat gf-cat-${item.category}`}>{item.category.replaceAll('-', ' ')}</span>
              <p>{item.evidenceStrength}</p>
              <p className="text-muted">{item.theoreticalFeasibility}</p>
            </article>
          ))}
        </aside>
      </div>

      <section className="gf-bottom" aria-label="Experiment history, logs and references">
        <div>
          <h3>Experiment</h3>
          <label className="gf-label" htmlFor="gf-exp-name">Experiment name</label>
          <input id="gf-exp-name" value={experimentName} onChange={(event) => setExperimentName(event.target.value)} />
          <div className="gf-row">
            <Button size="sm" onClick={saveExperiment}>Save experiment</Button>
            <Button size="sm" variant="secondary" onClick={() => {
              const copy = duplicateExperiment(currentExperiment());
              const next = [copy, ...experiments];
              saveFoundryExperiments(next);
              setExperiments(next);
              appendLog(`Duplicated experiment as ${copy.specimenId}.`);
            }}>Duplicate current</Button>
          </div>
          {persistMessage && <p className="text-muted">{persistMessage}</p>}
          {observation && (
            <ul className="gf-obs">
              {observation.characteristics.map((item) => <li key={item}>{item}</li>)}
            </ul>
          )}
        </div>
        <div>
          <h3>History and logs</h3>
          <ol className="gf-log">
            {simulation.history.slice().reverse().map((entry) => <li key={entry.id}>{entry.summary}</li>)}
            {log.map((entry) => <li key={entry}>{entry}</li>)}
          </ol>
        </div>
        <div>
          <h3>References</h3>
          <ul className="gf-refs">
            {(analysis.references.length ? analysis.references : base.references).map((ref) => (
              <li key={`${ref.label}-${ref.url}`}><a href={ref.url} target="_blank" rel="noreferrer">{ref.label}</a></li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}
