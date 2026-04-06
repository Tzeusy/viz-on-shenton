# Provenance

## Purpose

Record and preserve a complete audit trail for every assistant-led edit, linking user requests to resolved intents, structured plans, and validation outcomes so prior changes can always be explained.

## Requirements

### Requirement: Record assistant provenance

The system MUST record provenance for each assistant-led edit request, including the user request, the resolved intent, the selected context, the structured plan, and the validation outcome.

#### Scenario: Inspect a prior edit
- **WHEN** a user revisits a past apartment change
- **THEN** the system can show what was asked, what the assistant inferred, and why the resulting plan was accepted or rejected

### Requirement: Preserve provenance with state

The system MUST keep provenance attached to the editable apartment history so a saved apartment document can explain how its current state was produced.

#### Scenario: Reload a saved design
- **WHEN** a saved apartment document is reopened
- **THEN** the system can display the prior edit trail for accepted changes

### Requirement: Distinguish accepted and rejected outcomes

The system MUST distinguish accepted, staged, clarified, and rejected assistant outcomes in provenance records.

#### Scenario: Failed request trace
- **WHEN** the assistant rejects an unsupported request
- **THEN** the provenance record shows the rejection reason instead of implying a committed edit
