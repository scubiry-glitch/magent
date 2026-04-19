// ============================================================
// AI Director Studio — Contract Validators
// 验收口径 2：文本模型输出 JSON 能被 validator 接住
// 验收口径 B：非法 JSON / 缺字段 / 空数组 / 非法 status
// 所有结构化结果必须先过 validator，不允许页面直接信任模型输出
// ============================================================

// ── 通用解析 ───────────────────────────────────────────────

export interface ValidationResult<T> {
  valid: true;
  data: T;
  warnings: string[];
}

export interface ValidationFailure {
  valid: false;
  errors: ValidationError[];
}

export type SafeParseResult<T> = ValidationResult<T> | ValidationFailure;

export interface ValidationError {
  path: string;          // e.g. "data.characterSeeds[0].name"
  message: string;
  code: ValidationErrorCode;
}

export type ValidationErrorCode =
  | 'MISSING_FIELD'
  | 'WRONG_TYPE'
  | 'EMPTY_ARRAY'
  | 'INVALID_ENUM'
  | 'PARSE_ERROR'
  | 'OUT_OF_RANGE';

// ── 通用 safe parse ────────────────────────────────────────

export function safeParseJson<T>(
  raw: string,
  schema: ValidationSchema<T>
): SafeParseResult<T> {
  let obj: unknown;
  try {
    obj = JSON.parse(raw);
  } catch {
    return {
      valid: false,
      errors: [{ path: '', message: '无法解析为有效 JSON', code: 'PARSE_ERROR' }],
    };
  }
  return validateObject(obj, schema, 'data');
}

// ── Schema 类型 ────────────────────────────────────────────

export type ValidationSchema<T> = {
  [K in keyof T]?: FieldSchema<T[K]>;
};

export type FieldSchema<T> =
  | { type: 'string'; required?: boolean; minLength?: number; enum?: string[] }
  | { type: 'number'; required?: boolean; min?: number; max?: number }
  | { type: 'boolean' }
  | { type: 'array'; itemSchema: FieldSchema<unknown>; minItems?: number }
  | { type: 'object'; schema: ValidationSchema<unknown> }
  | { type: 'string | undefined' }
  | { type: 'unknown' };

// ── 核心验证引擎 ───────────────────────────────────────────

export function validateObject<T>(
  obj: unknown,
  schema: ValidationSchema<T>,
  path: string
): SafeParseResult<T> {
  const errors: ValidationError[] = [];
  const warnings: string[] = [];

  if (typeof obj !== 'object' || obj === null) {
    return {
      valid: false,
      errors: [{ path, message: `期望 object，实际 ${typeof obj}`, code: 'WRONG_TYPE' }],
    };
  }

  const record = obj as Record<string, unknown>;

  for (const [key, fieldSchema] of Object.entries(schema)) {
    const fieldPath = `${path}.${key}`;
    const value = record[key];
    const result = validateField(value, fieldSchema as FieldSchema<unknown>, fieldPath);
    if (!result.valid) {
      errors.push(...result.errors);
    } else {
      warnings.push(...result.warnings);
    }
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }
  return { valid: true, data: obj as T, warnings };
}

function validateField(
  value: unknown,
  schema: FieldSchema<unknown>,
  path: string
): { valid: boolean; errors: ValidationError[]; warnings: string[] } {
  const errors: ValidationError[] = [];
  const warnings: string[] = [];

  const isRequired = (schema as { required?: boolean }).required !== false;
  const isMissing = value === undefined || value === null;

  if (isMissing) {
    if (isRequired && schema.type !== 'string | undefined') {
      errors.push({ path, message: `缺少必填字段`, code: 'MISSING_FIELD' });
    }
    return { valid: errors.length === 0, errors, warnings };
  }

  switch (schema.type) {
    case 'string': {
      if (typeof value !== 'string') {
        errors.push({ path, message: `期望 string，实际 ${typeof value}`, code: 'WRONG_TYPE' });
      } else {
        if (schema.minLength && value.length < schema.minLength) {
          errors.push({ path, message: `字符串长度不能小于 ${schema.minLength}`, code: 'OUT_OF_RANGE' });
        }
        if (schema.enum && !schema.enum.includes(value)) {
          errors.push({ path, message: `值必须是 ${schema.enum.join(' | ')} 之一`, code: 'INVALID_ENUM' });
        }
      }
      break;
    }
    case 'number': {
      if (typeof value !== 'number') {
        errors.push({ path, message: `期望 number，实际 ${typeof value}`, code: 'WRONG_TYPE' });
      } else {
        if (schema.min !== undefined && value < (schema.min as number)) {
          errors.push({ path, message: `值不能小于 ${schema.min}`, code: 'OUT_OF_RANGE' });
        }
        if (schema.max !== undefined && value > (schema.max as number)) {
          errors.push({ path, message: `值不能大于 ${schema.max}`, code: 'OUT_OF_RANGE' });
        }
      }
      break;
    }
    case 'boolean': {
      if (typeof value !== 'boolean') {
        errors.push({ path, message: `期望 boolean，实际 ${typeof value}`, code: 'WRONG_TYPE' });
      }
      break;
    }
    case 'array': {
      if (!Array.isArray(value)) {
        errors.push({ path, message: `期望 array，实际 ${typeof value}`, code: 'WRONG_TYPE' });
      } else {
        if (schema.minItems !== undefined && value.length < schema.minItems) {
          errors.push({ path, message: `数组长度不能小于 ${schema.minItems}，当前 ${value.length}`, code: 'EMPTY_ARRAY' });
        }
        for (let i = 0; i < value.length; i++) {
          const itemResult = validateField(value[i], schema.itemSchema, `${path}[${i}]`);
          if (!itemResult.valid) {
            errors.push(...itemResult.errors);
          } else {
            warnings.push(...itemResult.warnings);
          }
        }
      }
      break;
    }
    case 'object': {
      if (typeof value !== 'object' || value === null || Array.isArray(value)) {
        errors.push({ path, message: `期望 object，实际 ${typeof value}`, code: 'WRONG_TYPE' });
      } else {
        const objResult = validateObject(value, (schema as { schema: ValidationSchema<unknown> }).schema, path) as { valid: boolean; errors: ValidationError[]; warnings: string[] };
        if (!objResult.valid) {
          errors.push(...objResult.errors);
        } else {
          warnings.push(...objResult.warnings);
        }
      }
      break;
    }
    case 'string | undefined':
    case 'unknown':
      // 允许任意值
      break;
  }

  return { valid: errors.length === 0, errors, warnings };
}

// ── 辅助：构造 fallback error shape ─────────────────────────

export function createFallbackError(reason: string): { success: false; error: string; code: 'UNKNOWN_ERROR'; retryable: boolean } {
  return {
    success: false,
    error: reason,
    code: 'UNKNOWN_ERROR',
    retryable: false,
  };
}
