/** Returns the value, or fails the test with a clear message when it is missing. */
export function must<T>(value: T | null | undefined, what = 'element'): T {
  if (value === null || value === undefined) throw new Error(`Expected ${what} to exist`)
  return value
}
