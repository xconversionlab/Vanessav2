export interface DbError {
  message: string;
  code?: string;
}

export interface DbResult<T> {
  data: T | null;
  error: DbError | null;
  count?: number | null;
}

export interface Query extends PromiseLike<DbResult<unknown>> {
  select(columns?: string, options?: { count?: "exact"; head?: boolean }): Query;
  insert(values: unknown): Query;
  update(values: unknown): Query;
  delete(): Query;
  eq(column: string, value: unknown): Query;
  is(column: string, value: null | boolean): Query;
  in(column: string, values: readonly unknown[]): Query;
  like(column: string, pattern: string): Query;
  order(column: string, options?: { ascending?: boolean }): Query;
  limit(count: number): Query;
  maybeSingle(): Promise<DbResult<Record<string, unknown> | null>>;
  single(): Promise<DbResult<Record<string, unknown> | null>>;
}

export function commercialFrom(client: unknown, table: string): Query {
  const typed = client as { from: (name: string) => Query };
  return typed.from(table);
}

export function asRows<T>(data: unknown): T[] {
  return Array.isArray(data) ? (data as T[]) : [];
}

export function asRow<T>(data: unknown): T | null {
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  return data as T;
}

export function asNumber(value: unknown, fallback = 0): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "" && Number.isFinite(Number(value))) return Number(value);
  return fallback;
}

export function asDate(value: unknown): string | null {
  if (typeof value !== "string" || value.length < 10) return null;
  const date = value.slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null;
}

export function isMissingRelation(error: DbError | null): boolean {
  if (!error) return false;
  const message = error.message.toLowerCase();
  return (
    error.code === "42P01" ||
    error.code === "PGRST205" ||
    message.includes("does not exist") ||
    message.includes("schema cache")
  );
}

export function isMissingColumn(error: DbError | null): boolean {
  if (!error) return false;
  const message = error.message.toLowerCase();
  return error.code === "42703" || error.code === "PGRST204" || (message.includes("column") && message.includes("does not exist"));
}

export function isUniqueViolation(error: DbError | null): boolean {
  if (!error) return false;
  return error.code === "23505" || error.message.toLowerCase().includes("duplicate");
}

export function blankToNull(value: string | undefined | null): string | null {
  const trimmed = value?.trim() ?? "";
  return trimmed ? trimmed : null;
}
