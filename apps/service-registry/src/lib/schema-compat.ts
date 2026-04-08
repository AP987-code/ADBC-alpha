/**
 * Schema compatibility checker.
 * Detects breaking changes between two JSON Schema versions.
 *
 * Breaking changes:
 *  - Removing a required field
 *  - Changing a field type
 *  - Adding a new required field (existing clients won't send it)
 */

interface JsonSchema {
  type?: string;
  properties?: Record<string, JsonSchema>;
  required?: string[];
  [key: string]: unknown;
}

export interface CompatibilityResult {
  is_breaking: boolean;
  breaking_changes: string[];
  warnings: string[];
}

export function checkCompatibility(
  oldSchema: JsonSchema,
  newSchema: JsonSchema,
): CompatibilityResult {
  const breaking: string[] = [];
  const warnings: string[] = [];

  const oldProps = oldSchema.properties ?? {};
  const newProps = newSchema.properties ?? {};
  const oldRequired = new Set(oldSchema.required ?? []);
  const newRequired = new Set(newSchema.required ?? []);

  // Check for removed fields
  for (const field of Object.keys(oldProps)) {
    if (!(field in newProps)) {
      breaking.push(`Field removed: '${field}'`);
    }
  }

  // Check for type changes
  for (const field of Object.keys(newProps)) {
    if (field in oldProps) {
      const oldType = oldProps[field]?.type;
      const newType = newProps[field]?.type;
      if (oldType && newType && oldType !== newType) {
        breaking.push(`Field '${field}' type changed from '${oldType}' to '${newType}'`);
      }
    }
  }

  // Check for new required fields
  for (const field of newRequired) {
    if (!oldRequired.has(field) && !(field in oldProps)) {
      breaking.push(`New required field added: '${field}'`);
    } else if (!oldRequired.has(field)) {
      warnings.push(`Field '${field}' is now required (was optional)`);
    }
  }

  // Check for removed required constraint (non-breaking but worth noting)
  for (const field of oldRequired) {
    if (!newRequired.has(field)) {
      warnings.push(`Field '${field}' is no longer required (non-breaking)`);
    }
  }

  return {
    is_breaking: breaking.length > 0,
    breaking_changes: breaking,
    warnings,
  };
}
