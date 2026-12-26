import schema from './todo.schema.json' with { type: 'json' }
import { TITLE_SPACES, type Command, type Response, type TodoList } from './todo.gen.ts'

export * from './todo.gen.ts'

export function normalizeTitle(title: string): string {
  let start = 0
  let end = title.length
  while (start < end && TITLE_SPACES.has(title.charCodeAt(start))) start++
  while (end > start && TITLE_SPACES.has(title.charCodeAt(end - 1))) end--
  return title.slice(start, end)
}

// The closed subset of JSON Schema emitted by LeanTodo.Schema.
type Rule = {
  $ref?: string
  const?: unknown
  oneOf?: Rule[]
  type?: string
  minimum?: number
  maximum?: number
  pattern?: string
  maxLength?: number
  minLength?: number
  maxItems?: number
  items?: Rule
  properties?: Partial<Record<string, Rule>>
  required?: string[]
}

const definitions: Record<string, Rule> = schema.$defs

function matches(rule: Rule, value: unknown): boolean {
  if (rule.$ref) return matches(definitions[rule.$ref.slice('#/$defs/'.length)], value)
  if ('const' in rule) return rule.const === value
  if (rule.oneOf) return rule.oneOf.filter((option) => matches(option, value)).length === 1
  switch (rule.type) {
    case 'object':
      return (
        typeof value === 'object' &&
        value !== null &&
        !Array.isArray(value) &&
        Object.keys(value).length === rule.required!.length &&
        rule.required!.every(
          (key) =>
            Object.hasOwn(value, key) &&
            matches(rule.properties![key]!, (value as Record<string, unknown>)[key]),
        )
      )
    case 'array':
      return (
        Array.isArray(value) &&
        value.length <= rule.maxItems! &&
        value.every((item) => matches(rule.items!, item))
      )
    case 'integer':
      return (
        typeof value === 'number' &&
        Number.isSafeInteger(value) &&
        value >= rule.minimum! &&
        value <= rule.maximum!
      )
    case 'boolean':
      return typeof value === 'boolean'
    case 'string':
      if (typeof value !== 'string' || /[\uD800-\uDFFF]/u.test(value)) return false
      if (rule.maxLength && Array.from(value).length > rule.maxLength) return false
      if (rule.minLength && value.length < rule.minLength) return false
      return !rule.pattern || new RegExp(rule.pattern, 'u').test(value)
    default:
      throw new Error('Unsupported Lean schema')
  }
}

export function isValidTitle(title: string): boolean {
  return matches(definitions.Title, title)
}

export function parseCommand(value: unknown): Command {
  if (!matches(definitions.Command, value)) throw new Error('Invalid todo command')
  const command = value as Command
  return command.type === 'add' ? { type: 'add', title: normalizeTitle(command.title) } : command
}

export function parseLeanResponse(stdout: string): TodoList {
  const value: unknown = JSON.parse(stdout)
  if (!matches(definitions.Response, value)) throw new Error('Invalid todo response')
  const response = value as Response
  if (!response.ok) throw new Error(response.error)

  const { items, nextId } = response.state
  const ids = new Set(items.map((item) => item.id))
  if (ids.size !== items.length || items.some((item) => item.id >= nextId)) {
    throw new Error('Invalid todo IDs')
  }
  return response.state
}
