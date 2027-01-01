import { PageHeader } from '../components/ui/PageHeader';
import { AboutThisTool } from '../components/ui/AboutThisTool';
import { ResearchCopilotWorkspace } from '../components/copilot/ResearchCopilotWorkspace';

export function ResearchCopilotPage() {
  return (
    <div className="copilot-page">
      <PageHeader
        title="Genesis Research Copilot"
        subtitle="AI-assisted in silico study design, simulation, and interpretation"
      />
      <AboutThisTool
        title="Understanding Research Copilot"
        whatIsThis="A research assistant that turns a natural-language objective into an editable computational study, then runs the existing Genesis engines."
        whyUseIt="Plan cancer, genome, and Virtual Lab investigations without leaving Genesis Lab, while keeping evidence, hypotheses, and simulated results clearly labelled."
        whatCanILearn="How to separate retrieved scientific records, hypothetical mechanisms, engine outputs, and AI interpretation."
        caveat="Copilot never treats a simulation as proof of a real-world treatment or cure, and it never invents numerical results."
      />
      <ResearchCopilotWorkspace />
    </div>
  );
}
