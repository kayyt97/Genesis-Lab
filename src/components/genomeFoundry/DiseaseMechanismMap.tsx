import { useState } from 'react';
import { investigationFor } from '../../genomeFoundry/data/diseaseCatalogue';
import type { DiseaseCaseStudy } from '../../genomeFoundry/data/humanDiseases';

interface DiseaseMechanismMapProps {
  study: DiseaseCaseStudy;
}

export function DiseaseMechanismMap({ study }: DiseaseMechanismMapProps) {
  const investigation = investigationFor(study);
  const nodes = [
    ...investigation.causativeGenes.map((gene) => ({ id: `cause-${gene.symbol}`, label: gene.symbol, kind: 'Gene', detail: `${gene.relation}; role: ${gene.role}. ${gene.note}` })),
    ...investigation.susceptibilityGenes.map((gene) => ({ id: `sus-${gene.symbol}`, label: gene.symbol, kind: 'Gene', detail: `${gene.relation}; role: ${gene.role}. ${gene.note}` })),
    { id: 'protein', label: 'Protein / molecular function', kind: 'Protein', detail: study.proteinContrast.normal },
    { id: 'pathway', label: study.pathway, kind: 'Pathway', detail: study.mechanism },
    ...study.organs.map((organ) => ({ id: `organ-${organ}`, label: organ, kind: 'Organ system', detail: `${organ} is listed as an affected tissue or system for this educational case.` })),
    { id: 'disease', label: study.name, kind: 'Disease manifestation', detail: study.evidenceNote },
  ];
  const [selectedId, setSelectedId] = useState(nodes[0]?.id ?? 'disease');
  const selected = nodes.find((node) => node.id === selectedId) ?? nodes[nodes.length - 1];

  return (
    <section className="gf-map" aria-label="Disease mechanism map">
      <h3>Disease mechanism map</h3>
      <p className="text-muted">Gene, protein, pathway, organ and manifestation are linked for inspection. Association is not displayed as causation.</p>
      <div className="gf-map-flow">
        {nodes.map((node, index) => (
          <button key={node.id} type="button" className={node.id === selectedId ? 'active' : ''} onClick={() => setSelectedId(node.id)}>
            <span>{node.kind}</span>
            <strong>{node.label}</strong>
            {index < nodes.length - 1 && <em aria-hidden="true">→</em>}
          </button>
        ))}
      </div>
      {selected && (
        <article className="gf-finding">
          <strong>{selected.label}</strong>
          <p>{selected.detail}</p>
        </article>
      )}
      {!investigation.causativeGenes.length && (
        <p className="gf-warn">No causative gene is displayed for this condition. Susceptibility or association genes, if listed, are labelled separately.</p>
      )}
    </section>
  );
}
