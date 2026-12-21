/** How many of `filters` differ from `defaults`; keys in `ignore` (the search box) don't count. */
export function countActiveFilters(filters, defaults, ignore = ['query']) {
  return Object.keys(defaults).filter((key) => !ignore.includes(key) && filters[key] !== defaults[key]).length
}
