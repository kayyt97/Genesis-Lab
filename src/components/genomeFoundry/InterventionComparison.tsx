import type { DiseaseCaseStudy } from '../../genomeFoundry/data/humanDiseases';
import type { EnvironmentalFactor, HypotheticalAnnotation } from '../../genomeFoundry/types';
import { modelInterventionOutcome } from '../../genomeFoundry/services/interventionModel';

interface InterventionComparisonProps {
  study: DiseaseCaseStudy;
  annotations: HypotheticalAnnotation[];
  environment: EnvironmentalFactor[];
}

export function InterventionComparison({ study, annotations, environment }: InterventionComparisonProps) {
  const outcome = modelInterventionOutcome(study, annotations, environment);
  return (
    <section className="gf-compare-grid" aria-label="Baseline versus experimental comparison">
      <article className="gf-finding">
        <h3>Reference biological state</h3>
        <p>{study.proteinContrast.normal}</p>
        <p className="text-muted">The reference genome and baseline biology are unchanged.</p>
      </article>
      <article className="gf-finding">
        <h3>Documented disease mechanism</h3>
        <p>{study.mechanism}</p>
      </article>
      <article className="gf-finding">
        <h3>Hypothetically modified state</h3>
        {annotations.length === 0 ? <p>No genetic simulation annotations are active.</p> : (
          <ul>{annotations.map((item) => <li key={item.id}>{item.symbol}: {item.kind.replaceAll('-', ' ')}</li>)}</ul>
        )}
        <p>Environmental variables: {environment.filter((item) => item.active).map((item) => item.label).join(', ') || 'none active'}</p>
      </article>
      <article className="gf-finding">
        <h3>Outcome category</h3>
        <p className="gf-kicker">{outcome.category.replaceAll('-', ' ')}</p>
        <p>Mechanisms addressed: {outcome.mechanismsAddressed.join(' ')}</p>
        <p>Unresolved: {outcome.mechanismsUnresolved.join(' ')}</p>
        <p>Possible disruption: {outcome.possibleDisruption.join(' ')}</p>
        <p>Unknown interactions: {outcome.unknownInteractions.join(' ')}</p>
        <p className="text-muted">This comparison is an educational simulation, not a prediction of treatment response or cure.</p>
      </article>
    </section>
  );
}
