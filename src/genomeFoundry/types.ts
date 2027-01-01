/** Genome Foundry domain types. Reference records and simulation annotations are distinct. */

export type EvidenceLayer =
  | 'established-genomic-information'
  | 'documented-biological-mechanism'
  | 'computational-modelling'
  | 'scientifically-informed-hypothesis'
  | 'speculative-visual-representation';

export type PlausibilityCategory =
  | 'supported-by-existing-evidence'
  | 'plausible-but-unvalidated'
  | 'highly-speculative'
  | 'insufficient-evidence'
  | 'conflicting-evidence';

export type TraitComplexity = 'simple' | 'polygenic' | 'environmentally-influenced' | 'developmentally-complex';

export type TraitCategory =
  | 'pigmentation'
  | 'body-patterning'
  | 'skin-appearance'
  | 'anatomical-morphology'
  | 'eye-appearance'
  | 'body-proportions'
  | 'external-physical-characteristics';

export type DataMode = 'live' | 'cached' | 'demonstration';

export type HypotheticalChangeKind =
  | 'expression-increase-hypothesis'
  | 'expression-decrease-hypothesis'
  | 'loss-of-function-hypothesis'
  | 'regulatory-uncertainty'
  | 'restoration-of-function-hypothesis'
  | 'epigenetic-mechanism-hypothesis'
  | 'downstream-effect-hypothesis';

export type DiseaseClass =
  | 'single-gene'
  | 'monogenic'
  | 'polygenic'
  | 'multifactorial'
  | 'epigenetic'
  | 'chromosomal'
  | 'imprinting'
  | 'acquired'
  | 'unresolved';

export type GeneRoleInDisease =
  | 'initiation'
  | 'progression'
  | 'susceptibility'
  | 'symptom-manifestation'
  | 'protective'
  | 'association-only';

export type EvidenceRelation =
  | 'established-causation'
  | 'statistical-association'
  | 'unconfirmed-hypothesis';

export type InterventionOutcomeCategory =
  | 'documented-biological-evidence'
  | 'theoretically-plausible-but-unvalidated'
  | 'insufficient-evidence'
  | 'conflicting-evidence'
  | 'potentially-disruptive'
  | 'unknown-outcome';

export interface EnvironmentalFactor {
  id: string;
  label: string;
  category: 'temperature' | 'allergen' | 'inflammation' | 'other';
  active: boolean;
}

export type DiseaseSearchField = 'condition' | 'gene' | 'chromosome' | 'variant' | 'gene-id';

export interface SourceReference {
  label: string;
  url: string;
  pmid?: string;
  note?: string;
}

export interface ClassificationRank {
  id?: number;
  name: string;
}

export interface ChromosomeRecord {
  name: string;
  length: number;
  refseq: string;
  genbank?: string;
  gcPercent?: number;
  ucsc?: string;
}

export interface GeneRecord {
  geneId: string;
  symbol: string;
  description?: string;
  geneType?: string;
  chromosome?: string | null;
  ensemblGeneIds: string[];
  swissProtAccessions: string[];
  assemblyAccession?: string | null;
  sequenceAccession?: string | null;
  start?: number | null;
  end?: number | null;
  orientation?: string | null;
  source: string;
  retrievedOn: string;
  liveLookup?: boolean;
}

export interface AssemblyRecord {
  accession: string;
  pairedAccession?: string | null;
  assemblyName: string;
  assemblyLevel?: string;
  assemblyStatus?: string;
  refseqCategory?: string;
  releaseDate?: string;
  submitter?: string | null;
  sourceDatabase?: string;
  totalSequenceLength?: number;
  gcPercent?: number;
  chromosomeCountReported?: number;
  annotationName?: string;
  annotationReleaseDate?: string;
  annotationPipeline?: string;
  geneCounts?: Record<string, number>;
}

export interface EnsemblAssemblyNote {
  species?: string | null;
  assemblyName?: string;
  assemblyAccession?: string;
  karyotype?: string[];
  retrievedOn?: string;
  available?: boolean;
  note?: string;
  error?: string;
}

export interface OrganismRecord {
  id: string;
  taxonId: number;
  scientificName: string;
  commonName: string;
  ensemblSpecies: string | null;
  classification: Record<string, ClassificationRank>;
  assembly: AssemblyRecord;
  chromosomes: ChromosomeRecord[];
  seedGenes: GeneRecord[];
  unavailableGeneSymbols: { symbol: string; reason: string }[];
  ensemblAssembly: EnsemblAssemblyNote | null;
  references: SourceReference[];
  retrievedOn: string;
  datasetVersion: string;
}

export interface PhenotypeTrait {
  id: string;
  category: TraitCategory;
  label: string;
  description: string;
  complexity: TraitComplexity;
  nativeOrganismIds: string[];
  mechanismIds: string[];
  visualKey: string;
  constraints: string[];
}

export interface MechanismRecord {
  id: string;
  name: string;
  summary: string;
  geneSymbols: string[];
  goTerms: string[];
  proteinNotes: string;
  regulatoryNotes: string;
  interactionNotes: string;
  developmentalNotes: string;
  conservationNotes: string;
  references: SourceReference[];
  evidenceStrength: 'documented-experimental' | 'documented-comparative' | 'limited';
}

export interface SelectedTrait {
  traitId: string;
  expression: number;
}

export interface HypotheticalAnnotation {
  id: string;
  organismId: string;
  geneId: string;
  symbol: string;
  chromosome?: string | null;
  kind: HypotheticalChangeKind;
  note: string;
  createdAt: string;
  layer: 'simulated-experimental-annotation';
}

export interface SimulationState {
  organismId: string;
  annotations: HypotheticalAnnotation[];
  history: SimulationHistoryEntry[];
  future: SimulationHistoryEntry[];
}

export interface SimulationHistoryEntry {
  id: string;
  action: 'add-annotation' | 'remove-annotation' | 'revert-all';
  summary: string;
  timestamp: string;
  annotationsAfter: HypotheticalAnnotation[];
}

export interface OrthologyFinding {
  querySymbol: string;
  baseGene?: GeneRecord | null;
  comparisonGene?: GeneRecord | null;
  ensemblHomologyType?: string;
  percentIdentity?: number;
  taxonomyLevel?: string;
  source: string;
  interpretation: string;
  sequenceSimilarityIsNotFunctionalCompatibility: true;
}

export interface ComparativeFinding {
  id: string;
  traitId: string;
  title: string;
  detail: string;
  layer: EvidenceLayer;
  category: PlausibilityCategory;
  references: SourceReference[];
  orthology: OrthologyFinding[];
}

export interface PlausibilityAssessment {
  traitId: string;
  traitLabel: string;
  category: PlausibilityCategory;
  evidenceStrength: string;
  functionalSimilarities: string[];
  potentialConflicts: string[];
  developmentalDependencies: string[];
  polygenicComplexity: string;
  unknownInteractions: string[];
  phenotypicUncertainty: string;
  theoreticalFeasibility: string;
  rationale: string[];
}

export interface AnalysisBundle {
  generatedAt: string;
  dataMode: DataMode;
  findings: ComparativeFinding[];
  assessments: PlausibilityAssessment[];
  limitations: string[];
  references: SourceReference[];
}

export interface ExperimentVersion {
  version: number;
  savedAt: string;
  summary: string;
  snapshot: Omit<FoundryExperiment, 'versionHistory'>;
}

export interface FoundryExperiment {
  id: string;
  specimenId: string;
  name: string;
  baseOrganismId: string;
  comparisonOrganismId: string | null;
  referenceGenomeVersion: string;
  referenceAssemblyAccession: string;
  desiredCharacteristics: SelectedTrait[];
  hypotheticalModifications: HypotheticalAnnotation[];
  comparativeFindings: ComparativeFinding[];
  plausibilityAssessment: PlausibilityAssessment[];
  visualPreview: {
    label: string;
    viewingAngle: ViewingAngle;
    speculative: true;
  };
  scientificReferences: SourceReference[];
  researchNotes: string;
  createdAt: string;
  updatedAt: string;
  version: number;
  versionHistory: ExperimentVersion[];
  selectedConditionId?: string | null;
  diseaseSearchQuery?: string;
  researchQuestions?: string[];
  environmentalFactors?: EnvironmentalFactor[];
}

export type ViewingAngle = 'lateral' | 'dorsal' | 'ventral';

export interface LibrarySnapshot {
  datasetVersion: string;
  retrievedOn: string;
  retrievedAt: string;
  sources: string[];
  organisms: OrganismRecord[];
}

export interface RemoteStatus {
  mode: DataMode;
  ncbiAvailable: boolean;
  ensemblAvailable: boolean;
  uniprotAvailable: boolean;
  goAvailable: boolean;
  message: string;
  lastCheckedAt: string | null;
}

export interface GeneFunctionAnnotation {
  symbol: string;
  uniprotAccession?: string;
  proteinName?: string;
  functionText?: string;
  goTerms: { id: string; name: string }[];
  source: string;
  retrievedOn: string;
}
