export interface ValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

export function validateAgentResponse(response: unknown): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (typeof response !== 'object' || response === null) {
    errors.push('响应必须是对象类型');
  }
  return { valid: errors.length === 0, errors, warnings };
}
