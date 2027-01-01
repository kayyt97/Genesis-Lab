import type { HypotheticalAnnotation, PlausibilityCategory } from '../../genomeFoundry/types';
import type { DiseaseCaseStudy } from '../../genomeFoundry/data/humanDiseases';

interface HumanPathwayViewProps {
  study: DiseaseCaseStudy | null;
  annotations: HypotheticalAnnotation[];
}

function categoryLabel(category: PlausibilityCategory): string {
  return category.replaceAll('-', ' ');
}

export function HumanPathwayView({ study, annotations }: HumanPathwayViewProps) {
  if (!study) {
    return (
      <section className="gf-pathway" aria-label="Human biological pathway visualisation">
        <h3>Biological pathway view</h3>
        <p className="text-muted">Select a human disease case to display documented tissues, protein function and uncertainty. No pathway is inferred without a selected condition.</p>
      </section>
    );
  }

  return (
    <section className="gf-pathway" aria-label="Human biological pathway visualisation">
      <h3>Biological pathway view</h3>
      <p className="gf-kicker">Documented mechanism and hypothetical outcome are shown separately</p>
      <div className="gf-pathway-grid">
        <article>
          <h4>Affected organs and tissues</h4>
          <ul>{study.organs.map((organ) => <li key={organ}>{organ}</li>)}</ul>
        </article>
        <article>
          <h4>Normal versus disrupted protein function</h4>
          <p><strong>Documented normal function.</strong> {study.proteinContrast.normal}</p>
          <p><strong>Documented disruption.</strong> {study.proteinContrast.disrupted}</p>
        </article>
        <article>
          <h4>Cellular pathway</h4>
          <p>{study.pathway}</p>
          <p className="text-muted">Evidence category: {categoryLabel(study.evidenceCategory)}</p>
        </article>
        <article>
          <h4>Hypothetical functional changes</h4>
          {annotations.length === 0 ? (
            <p className="text-muted">No simulation annotations are active. The reference genome is unchanged.</p>
          ) : (
            <ul>
              {annotations.map((item) => (
                <li key={item.id}>
                  Simulated {item.kind.replaceAll('-', ' ')} on {item.symbol}. Theoretical only; not a measured restoration of function.
                </li>
              ))}
            </ul>
          )}
        </article>
      </div>
      <h4>Limitations and uncertainties</h4>
      <ul>{study.limitations.map((item) => <li key={item}>{item}</li>)}</ul>
    </section>
  );
}
