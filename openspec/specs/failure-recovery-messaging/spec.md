# Failure and Recovery Messaging

## Purpose

Surface clear, actionable error messages when preview, apply, or persistence operations fail, ensuring the user understands what went wrong and what they can do next.

## Requirements

### Requirement: Explain failed preview or apply

The system MUST explain why a preview or apply action was rejected.

Source: RFC 0002
Scope: v1-mandatory

#### Scenario: Invalid edit request
- **WHEN** the user requests an unsupported or invalid change
- **THEN** the system shows a concise rejection reason that names the constraint or unsupported capability

### Requirement: Explain persistence failures

The system MUST surface save, load, and restore failures to the user.

Source: RFC 0001
Scope: v1-mandatory

#### Scenario: Save fails
- **WHEN** snapshot persistence cannot complete
- **THEN** the user sees a recovery message and the previously valid apartment state remains intact

### Requirement: Keep recovery actionable

The system MUST provide a clear next step when recovery is possible.

Source: RFC 0001
Scope: v1-mandatory

#### Scenario: Retry after failure
- **WHEN** a transient persistence or validation failure occurs
- **THEN** the system offers a concrete recovery action such as retry, re-preview, or discard pending changes
