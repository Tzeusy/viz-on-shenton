# Program Direction

## Purpose

Maintain a bounded, explicit v1 feature map with cross-change traceability to doctrine and RFC decisions, prohibiting hidden product surfaces.

## Requirements

### Requirement: Complete v1 feature map

The project MUST maintain a bounded, explicit OpenSpec change set that covers every v1 capability the application is intended to support.

Source: `about/heart-and-soul/v1.md`
Scope: v1-mandatory

#### Scenario: Review v1 scope coverage
- **WHEN** a maintainer reviews the product specification surface
- **THEN** each major v1 capability maps to a dedicated OpenSpec change instead of being implied only by umbrella prose

### Requirement: Cross-change traceability

Every v1 capability change MUST trace back to doctrine and RFC decisions.

Source: `about/heart-and-soul/vision.md`, RFC 0001, RFC 0002
Scope: v1-mandatory

#### Scenario: Challenge a proposed feature
- **WHEN** a new feature is proposed for v1
- **THEN** maintainers can determine whether it belongs inside an existing capability change, requires a new change, or is out of scope

### Requirement: No hidden product surfaces

The project MUST NOT rely on undocumented runtime behavior or planner behavior as a substitute for explicit capability specs.

Source: `about/heart-and-soul/vision.md`
Scope: v1-mandatory

#### Scenario: Discover a product behavior in code
- **WHEN** a user-visible behavior exists in the application
- **THEN** it is covered by a capability change or explicitly marked out of scope for v1
