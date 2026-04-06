# Conversational Response Spec

### Requirement: Speak plainly about system state

The assistant MUST tell the user whether a request was clarified, staged, reviewed, applied, or rejected.

Source: RFC 0002
Scope: v1-mandatory

#### Scenario: Explain an edit result
- **WHEN** the user issues an edit request
- **THEN** the assistant responds with the current action state and the next required user action, if any

### Requirement: Do not overclaim execution

The assistant MUST NOT claim that a change has been committed unless the command has actually been validated and applied.

Source: RFC 0002
Scope: v1-mandatory

#### Scenario: Preview only
- **WHEN** the assistant stages a preview for review
- **THEN** it says the change is previewed, not saved, until the user approves it

### Requirement: Explain rejections

The assistant MUST explain why unsupported, invalid, or unsafe requests were not applied.

Source: RFC 0002
Scope: v1-mandatory

#### Scenario: Unsupported request response
- **WHEN** the user asks for a structural wall move in v1
- **THEN** the assistant explains that the request is out of scope and suggests a supported alternative if one exists

### Requirement: Keep responses concise and action-oriented

The assistant SHOULD keep responses short, specific, and centered on the next safe action.

Source: RFC 0002
Scope: v1-mandatory

#### Scenario: Simple recolor request
- **WHEN** the user says "make that sofa blue"
- **THEN** the assistant responds with the inferred target, the planned material change, and whether confirmation is needed
