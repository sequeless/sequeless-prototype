# Domain docs: layout and consumer rules

## Layout

**Single-context:** The system glossary is [`GLOSSARY.md` in sequeless-home](https://github.com/sequeless/sequeless-home/blob/main/GLOSSARY.md). This repo has no `GLOSSARY.md` of its own. New Architecture Decision Records go in `docs/adr/`. The DR-NN decision log stays in `docs/architecture/02-decision-records.md`.

### Locations

- **Glossary**: the system glossary, [`GLOSSARY.md` in sequeless-home](https://github.com/sequeless/sequeless-home/blob/main/GLOSSARY.md)
- **Architecture Decision Records**: `docs/adr/`, one file per decision, numbered after `0000`, created from `docs/adr/_template.md`
- **DR-NN decision log**: `docs/architecture/02-decision-records.md`, kept as written

## Consumer rules

Skills and agents reading domain docs follow these rules:

1. **Glossary first**: Always read the system glossary before an ADR, since terms are defined there.
2. **One glossary**: There is one system glossary for all Sequeless repositories.
3. **Decision format**: Existing decisions are `### DR-NN <title>` sections in `docs/architecture/02-decision-records.md`, numbered in sequence, in the format stated at its top. New decisions are ADRs in `docs/adr/`, following `docs/adr/_template.md`.
4. **Linking**: Cite a decision by its number (such as DR-21 or ADR 0001).

## For humans

Edit the system glossary in sequeless-home to define terms that more than one repository uses. Add a new ADR in `docs/adr/` to record decisions about architecture, tech choices, and design trade-offs. Do not add new DR-NN sections to `docs/architecture/02-decision-records.md`. The skills will read these to understand your project's language and reasoning.
