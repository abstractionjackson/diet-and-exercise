/**
 * A small JSON Schema validator covering the subset of draft 2020-12 used by
 * this site's schemas: $ref, type, const, enum, required, properties,
 * additionalProperties, items, minItems, maxItems, uniqueItems, minLength,
 * maxLength, pattern, minimum, maximum, multipleOf and format "date".
 *
 * It exists so the schemas in /schemas are load-bearing rather than
 * decorative: every data file is checked against its schema at load time.
 * The content-administration application should use a full validator
 * (Ajv, say) since it is the thing that writes data; the site only reads it.
 */

const typeOf = (value) => {
  if (Array.isArray(value)) return 'array';
  if (value === null) return 'null';
  if (typeof value === 'number') return Number.isInteger(value) ? 'integer' : 'number';
  return typeof value;
};

const matchesType = (value, type) => {
  const actual = typeOf(value);
  if (type === 'number') return actual === 'number' || actual === 'integer';
  return actual === type;
};

export function isCalendarDate(value) {
  const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!parts) return false;
  const [year, month, day] = parts.slice(1).map(Number);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

const FORMATS = { date: isCalendarDate };

const sameValue = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export class SchemaRegistry {
  #byId = new Map();

  constructor(schemas = []) {
    for (const schema of schemas) this.add(schema);
  }

  add(schema) {
    if (!schema || !schema.$id) throw new Error('a registered schema needs an $id');
    this.#byId.set(schema.$id, schema);
    return this;
  }

  get(id) {
    return this.#byId.get(id);
  }

  /** @returns {{valid: boolean, errors: Array<{path: string, message: string}>}} */
  validate(value, schemaOrId) {
    const schema = typeof schemaOrId === 'string' ? this.get(schemaOrId) : schemaOrId;
    if (!schema) throw new Error(`no schema registered as "${schemaOrId}"`);
    const errors = [];
    this.#check(value, schema, '$', errors);
    return { valid: errors.length === 0, errors };
  }

  #check(value, schema, path, errors) {
    if (schema === true || schema == null) return;
    if (schema === false) {
      errors.push({ path, message: 'no value is allowed here' });
      return;
    }

    if (schema.$ref) {
      const target = this.get(schema.$ref);
      if (!target) errors.push({ path, message: `unresolved $ref "${schema.$ref}"` });
      else this.#check(value, target, path, errors);
    }

    if (schema.type !== undefined) {
      const types = Array.isArray(schema.type) ? schema.type : [schema.type];
      if (!types.some((type) => matchesType(value, type))) {
        errors.push({ path, message: `expected ${types.join(' or ')}, got ${typeOf(value)}` });
        return;
      }
    }

    if ('const' in schema && !sameValue(value, schema.const)) {
      errors.push({ path, message: `must equal ${JSON.stringify(schema.const)}` });
    }

    if (schema.enum && !schema.enum.some((option) => sameValue(value, option))) {
      errors.push({ path, message: `must be one of ${JSON.stringify(schema.enum)}` });
    }

    if (typeof value === 'string') this.#checkString(value, schema, path, errors);
    if (typeof value === 'number') this.#checkNumber(value, schema, path, errors);
    if (Array.isArray(value)) this.#checkArray(value, schema, path, errors);
    else if (value && typeof value === 'object') this.#checkObject(value, schema, path, errors);
  }

  #checkString(value, schema, path, errors) {
    if (schema.minLength !== undefined && value.length < schema.minLength) {
      errors.push({ path, message: `shorter than ${schema.minLength} characters` });
    }
    if (schema.maxLength !== undefined && value.length > schema.maxLength) {
      errors.push({ path, message: `longer than ${schema.maxLength} characters` });
    }
    if (schema.pattern && !new RegExp(schema.pattern, 'u').test(value)) {
      errors.push({ path, message: `does not match ${schema.pattern}` });
    }
    const format = FORMATS[schema.format];
    if (format && !format(value)) {
      errors.push({ path, message: `not a valid ${schema.format}` });
    }
  }

  #checkNumber(value, schema, path, errors) {
    if (schema.minimum !== undefined && value < schema.minimum) {
      errors.push({ path, message: `below the minimum of ${schema.minimum}` });
    }
    if (schema.maximum !== undefined && value > schema.maximum) {
      errors.push({ path, message: `above the maximum of ${schema.maximum}` });
    }
    if (schema.exclusiveMinimum !== undefined && value <= schema.exclusiveMinimum) {
      errors.push({ path, message: `must be greater than ${schema.exclusiveMinimum}` });
    }
    if (schema.multipleOf !== undefined) {
      const quotient = value / schema.multipleOf;
      if (Math.abs(quotient - Math.round(quotient)) > 1e-9) {
        errors.push({ path, message: `not a multiple of ${schema.multipleOf}` });
      }
    }
  }

  #checkArray(value, schema, path, errors) {
    if (schema.minItems !== undefined && value.length < schema.minItems) {
      errors.push({ path, message: `fewer than ${schema.minItems} items` });
    }
    if (schema.maxItems !== undefined && value.length > schema.maxItems) {
      errors.push({ path, message: `more than ${schema.maxItems} items` });
    }
    if (schema.uniqueItems) {
      const seen = new Set();
      for (const item of value) {
        const key = JSON.stringify(item);
        if (seen.has(key)) {
          errors.push({ path, message: `duplicate entry ${key}` });
          break;
        }
        seen.add(key);
      }
    }
    if (schema.items) {
      value.forEach((item, index) => this.#check(item, schema.items, `${path}[${index}]`, errors));
    }
  }

  #checkObject(value, schema, path, errors) {
    for (const key of schema.required ?? []) {
      if (!(key in value)) errors.push({ path: `${path}.${key}`, message: 'required property missing' });
    }
    const declared = schema.properties ?? {};
    for (const [key, subschema] of Object.entries(declared)) {
      if (key in value) this.#check(value[key], subschema, `${path}.${key}`, errors);
    }
    if (schema.additionalProperties === false) {
      for (const key of Object.keys(value)) {
        if (!(key in declared)) {
          errors.push({ path: `${path}.${key}`, message: 'property not allowed by the schema' });
        }
      }
    }
  }
}
