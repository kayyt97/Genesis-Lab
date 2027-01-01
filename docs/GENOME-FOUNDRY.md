# Genome Foundry

Genome Foundry is an independent computational genomics and speculative organism-modelling division of Genesis Lab.

It is a research workstation for public reference genomes, documented trait mechanisms, and labelled hypothetical phenotype models. It is not a creature-building game and it does not provide gene-editing instructions, synthesis-ready sequences, or wet-lab recommendations.

## Scientific layers

The workstation keeps five layers distinct:

1. Established genomic information — NCBI assemblies, chromosomes, annotated genes.
2. Documented biological mechanisms — curated literature associations with citations.
3. Computational modelling — comparative lookups, caching, and analysis rules.
4. Scientifically informed hypotheses — qualitative plausibility categories.
5. Speculative visual representations — 2D previews that respond to selected traits.

When evidence is missing, the interface reports insufficient or inconclusive results. It does not invent genomic records.

## Architecture

Genesis Lab remains a Vite + React + TypeScript application with browser `localStorage` persistence (`genesis-lab-state-v3`). Genome Foundry is added as a new route, `/genome-foundry`, and stores its own experiments under `genesis-genome-foundry-experiments-v1`. Existing modules, experiments, datasets, and saved research are not migrated or replaced.

| Layer | Location |
| --- | --- |
| Reference snapshot | `src/genomeFoundry/data/ncbiReferenceSnapshot.json` |
| Trait and mechanism catalogues | `src/genomeFoundry/data/` |
| Retrieval, cache, analysis, persistence | `src/genomeFoundry/services/` |
| Workstation UI | `src/pages/GenomeFoundry.tsx` |
| Illustrations | `src/components/genomeFoundry/OrganismPreview.tsx` |

Data retrieval, analysis, visualisation, and persistence are separate modules.

## Reference organisms

Initial library, with NCBI RefSeq reference assemblies retrieved on 2027-01-01:

| Organism | Taxon | Assembly | Accession |
| --- | --- | --- | --- |
| *Xenopus tropicalis* | 8364 | UCB_Xtro_10.0 | GCF_000004195.4 |
| *Ambystoma mexicanum* | 8296 | UKY_AmexF1_1 | GCF_040938575.1 |
| *Danio rerio* | 7955 | GRCz13ab | GCF_052040795.2 |
| *Gallus gallus* | 9031 | bGalGal1.mat.broiler.GRCg7b | GCF_016699485.2 |
| *Anolis carolinensis* | 28377 | rAnoCar3.1.pri | GCF_035594765.1 |
| *Mus musculus* | 10090 | GRCm39 | GCF_000001635.27 |
| *Homo sapiens* | 9606 | GRCh38.p14 | GCF_000001405.40 |

Chromosome tables come from NCBI sequence reports. Seed genes come from the NCBI Datasets Gene API. Entire genomes are not downloaded into the browser.

Ensembl assemblies can differ from the current NCBI reference. At retrieval, Ensembl still reported GRCz11 for zebrafish and AnoCar2.0v2 for green anole. Axolotl was not available through Ensembl REST. The UI labels these differences.

## Disease investigation workstation

The human Disease tab includes an expandable catalogue covering ear and neurological, respiratory and allergic, autoimmune, and genetic or developmental conditions. Additional conditions can be retrieved from MONDO, HPO, GWAS Catalog, Reactome, Orphanet and PubMed when those services respond.

Each condition records whether genes are established causes, susceptibility factors, statistical associations or unconfirmed hypotheses. Conditions with unknown or complex origins are not assigned an invented causative gene.

The mechanism map links gene, protein, pathway, organ and manifestation. Hypothetical interventions remain simulation annotations. Outcome categories are qualitative. Environmental variables such as allergen exposure are stored separately from genetic annotations.

## Human disease genetics

Selecting *Homo sapiens* enables an educational Human Disease Genetics mode. Users can search by condition, gene symbol, chromosome, variant or NCBI Gene ID.

The initial case library covers cystic fibrosis, sickle cell disease, phenylketonuria, Huntington’s disease, Duchenne muscular dystrophy, hereditary cancer susceptibility and Russell-Silver syndrome. It also distinguishes polygenic and chromosomal contexts from single-gene and imprinting disorders.

Evidence sources include the NCBI reference snapshot, ClinVar, ClinGen, UniProt and Gene Ontology where a live lookup succeeds. Demonstration mode uses retrieved snapshots and does not invent variant classifications.

Human hypothetical annotations can record restoration-of-function, expression, loss-of-function, regulatory, epigenetic and downstream-effect hypotheses. These remain simulation annotations. They are not clinical treatment instructions, executable editing designs or predictions that a disease has been eliminated.

## Live databases and demonstration mode

Live lookups use public APIs:

- NCBI Datasets v2
- Ensembl REST
- UniProt REST
- QuickGO
- NCBI ClinVar E-utilities, for human variant search
- ClinGen gene search, for human gene-disease curation flags

Responses are cached locally. Requests are queued and retried after rate-limit or transient failures. If remote databases are unavailable, Genome Foundry enters a labelled demonstration mode that uses the snapshot above. Demonstration mode does not fabricate missing genes or statistics.

No API keys are required for these public endpoints. If a key is added later, it must be supplied through environment variables and never committed.

## Hypothetical modifications

The reference genome is immutable. Researchers may add abstract simulation annotations such as an expression or loss-of-function hypothesis. Those annotations can be undone or reverted. They are not sequence edits.

## Plausibility categories

Assessments use qualitative categories only:

- Supported by existing evidence
- Plausible but unvalidated
- Highly speculative
- Insufficient evidence
- Conflicting evidence

Numerical compatibility scores are not reported as probabilities.

## Local execution

```bash
npm install
npm run dev
```

Open the Genome Foundry route from the sidebar or `/genome-foundry`.

Production build:

```bash
npm run build
```

Tests:

```bash
bun test src/tests
```

Existing Genesis Lab tests remain in `src/tests`. Genome Foundry tests are in `src/tests/genomeFoundry.test.ts`.

## Deployment

This work does not change production deployment settings, `deploy.ps1`, or the frontend deploy workflow. Do not merge to the production branch or deploy without explicit approval.

## Snapshot regeneration

`src/genomeFoundry/data/ncbiReferenceSnapshot.json` is a retrieved public-data snapshot. Regenerating it requires network access to NCBI Datasets and should record a new retrieval date. Do not hand-edit accessions or coordinates.
