# Intent Resolution

## Purpose

Resolve natural-language requests into bounded apartment edit intents, classify unsupported requests, resolve deictic references from context, and avoid false certainty when targets remain ambiguous.

## Requirements

### Requirement: Resolve to bounded edit intents

The system MUST resolve supported natural-language requests into bounded apartment edit intents such as add, move, rotate, recolor, replace, or remove.

#### Scenario: Place furniture from text
- **WHEN** the user says "put a sofa here"
- **THEN** the system resolves the request to an add-furniture intent with an asset reference and placement target

### Requirement: Preserve unsupported intent boundaries

The system MUST classify requests that fall outside v1 as unsupported instead of fabricating a plan.

#### Scenario: Structural wall edit
- **WHEN** the user asks to move a structural wall
- **THEN** the system resolves the request as unsupported and explains that structural changes are out of scope

### Requirement: Resolve deictic references

The system MUST resolve phrases such as "that sofa", "this table", or "here" using selection context, viewport context, and visible scene state.

#### Scenario: Recolor a selected entity
- **WHEN** the user says "make that sofa blue"
- **THEN** the system resolves the target entity from selection context and maps the request to a material update intent

### Requirement: Avoid false certainty

The system MUST NOT claim that an intent is resolved when the target, asset, or requested change remains ambiguous.

#### Scenario: Unclear target
- **WHEN** the request refers to a target that cannot be uniquely identified from context
- **THEN** the system marks the intent unresolved and routes the request to clarification or review
