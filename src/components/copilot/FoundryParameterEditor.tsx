import { useMemo, useState } from 'react';
import { Button } from '../ui/Button';
import { listReferenceOrganisms } from '../../genomeFoundry/data/library';
import { organismIndex } from '../../catalogue/index';
import {
  FOUNDRY_ANNOTATION_KINDS,
  FOUNDRY_ANNOTATION_LABELS,
  searchFoundryGenes,
} from '../../services/copilotCatalogue';
import type { CopilotStudyDesign } from '../../types/copilot';
import type { HypotheticalChangeKind } from '../../genomeFoundry/types';

export function FoundryParameterEditor({
  study,
  onChange,
  onRevalidate,
}: {
  study: CopilotStudyDesign;
  onChange: (study: CopilotStudyDesign) => void;
  onRevalidate: () => void;
}) {
  const [geneQuery, setGeneQuery] = useState('');
  const [organismQuery, setOrganismQuery] = useState('');
  const foundry = study.simulationPlan.foundry;
  const foundryOrganisms = useMemo(() => {
    const q = organismQuery.trim().toLowerCase();
    return listReferenceOrganisms().filter((organism) =>
      !q
      || organism.id.toLowerCase().includes(q)
      || organism.commonName.toLowerCase().includes(q)
      || organism.scientificName.toLowerCase().includes(q),
    );
  }, [organismQuery]);
  const virtualOrganisms = useMemo(() => {
    const q = organismQuery.trim().toLowerCase();
    return organismIndex.getAll()
      .filter((entry) => entry.simulationReady)
      .filter((entry) => !q || entry.id.toLowerCase().includes(q) || entry.name.toLowerCase().includes(q) || entry.scientificName.toLowerCase().includes(q))
      .slice(0, 40);
  }, [organismQuery]);
  const geneOptions = foundry ? searchFoundryGenes(foundry.organismId, geneQuery) : [];

  const updateFoundry = (patch: Partial<NonNullable<CopilotStudyDesign['simulationPlan']['foundry']>>) => {
    onChange({
      ...study,
      simulationPlan: {
        ...study.simulationPlan,
        foundry: {
          organismId: foundry?.organismId ?? 'GF-HSAP',
          diseaseCaseId: foundry?.diseaseCaseId ?? null,
          annotations: foundry?.annotations ?? [],
          ...patch,
        },
      },
    });
  };

  return (
    <div className="copilot-foundry-editor">
      <h4>Simulation catalogue and parameters</h4>
      <label>
        Search catalogues
        <input value={organismQuery} onChange={(e) => setOrganismQuery(e.target.value)} placeholder="Search human, GF-HSAP, A549, E. coli…" />
      </label>
      {(study.simulationPlan.engine === 'virtual-lab' || study.simulationPlan.engine === 'combined') && (
        <label>
          Virtual Lab organism
          <select
            value={study.simulationPlan.organismId ?? ''}
            onChange={(e) => onChange({
              ...study,
              simulationPlan: { ...study.simulationPlan, organismId: e.target.value || null },
            })}
          >
            <option value="">Select a Virtual Lab organism</option>
            {virtualOrganisms.map((entry) => (
              <option key={entry.id} value={entry.id}>{entry.name} · {entry.id}</option>
            ))}
          </select>
        </label>
      )}
      {(study.simulationPlan.engine === 'genome-foundry' || study.simulationPlan.engine === 'combined' || study.simulationPlan.foundry) && (
        <>
          <label>
            Genome Foundry reference organism
            <select
              value={foundry?.organismId ?? ''}
              onChange={(e) => updateFoundry({ organismId: e.target.value, annotations: [] })}
            >
              <option value="">Select a reference genome</option>
              {foundryOrganisms.map((organism) => (
                <option key={organism.id} value={organism.id}>
                  {organism.commonName} ({organism.scientificName}) · {organism.id}
                </option>
              ))}
            </select>
          </label>
          <p className="text-muted">
            Genome Foundry identifiers use the GF- prefix. Virtual Lab identifiers use ORG-. Reference genomes are not rewritten.
          </p>
          <label>
            Search available gene records
            <input value={geneQuery} onChange={(e) => setGeneQuery(e.target.value)} placeholder="CFTR, HBB, HTT…" />
          </label>
          <p className="text-muted">Catalogue genes: {geneOptions.join(', ') || 'None match this search.'}</p>
          {(foundry?.annotations ?? []).map((annotation, index) => (
            <div key={`${annotation.symbol}-${index}`} className="copilot-annotation-card">
              <label>
                Gene symbol
                <select
                  value={annotation.symbol}
                  onChange={(e) => {
                    const annotations = [...(foundry?.annotations ?? [])];
                    annotations[index] = { ...annotation, symbol: e.target.value };
                    updateFoundry({ annotations });
                  }}
                >
                  {[annotation.symbol, ...geneOptions.filter((symbol) => symbol !== annotation.symbol)].map((symbol) => (
                    <option key={symbol} value={symbol}>{symbol}</option>
                  ))}
                </select>
              </label>
              <label>
                Investigation type
                <select
                  value={annotation.kind}
                  onChange={(e) => {
                    const annotations = [...(foundry?.annotations ?? [])];
                    annotations[index] = { ...annotation, kind: e.target.value as HypotheticalChangeKind };
                    updateFoundry({ annotations });
                  }}
                >
                  {FOUNDRY_ANNOTATION_KINDS.map((kind) => (
                    <option key={kind} value={kind}>{FOUNDRY_ANNOTATION_LABELS[kind]}</option>
                  ))}
                </select>
              </label>
              <label>
                Scientific rationale
                <textarea
                  value={annotation.rationale ?? annotation.note}
                  onChange={(e) => {
                    const annotations = [...(foundry?.annotations ?? [])];
                    annotations[index] = { ...annotation, rationale: e.target.value, note: e.target.value };
                    updateFoundry({ annotations });
                  }}
                />
              </label>
              <p><strong>Evidence:</strong> {annotation.evidenceClassification ?? 'hypothetical'}</p>
              <p><strong>Uncertainties:</strong> {annotation.uncertainties ?? 'Hypothetical computational annotation only.'}</p>
              <Button
                variant="secondary"
                onClick={() => updateFoundry({
                  annotations: (foundry?.annotations ?? []).filter((_, itemIndex) => itemIndex !== index),
                })}
              >
                Remove annotation
              </Button>
            </div>
          ))}
          <Button
            variant="secondary"
            onClick={() => {
              const symbol = geneOptions[0];
              if (!symbol) return;
              updateFoundry({
                annotations: [
                  ...(foundry?.annotations ?? []),
                  {
                    symbol,
                    kind: 'regulatory-uncertainty',
                    note: `Manual hypothetical annotation for ${symbol}. This does not establish causation.`,
                    evidenceClassification: 'hypothetical',
                    rationale: 'Researcher-selected catalogue gene for computational review.',
                    uncertainties: 'Manual annotations remain hypothetical and do not rewrite the reference genome.',
                  },
                ],
              });
            }}
          >
            Add catalogue annotation
          </Button>
        </>
      )}
      <Button variant="secondary" onClick={onRevalidate}>Revalidate study</Button>
    </div>
  );
}
