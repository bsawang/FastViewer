const MAX_VALUE_LENGTH = 90

function displayValue(value: string, maxLength = MAX_VALUE_LENGTH): string {
  return value.length > maxLength ? `${value.slice(0, maxLength)}…` : value
}

export interface DetailGroup {
  title?: string
  rows: Array<[string, string]>
}

export function renderDetailGroups(
  container: HTMLElement,
  groups: DetailGroup[],
  maxLength = MAX_VALUE_LENGTH,
): void {
  container.replaceChildren()
  let count = 0
  for (const group of groups) {
    if (group.rows.length === 0) continue
    if (group.title) {
      const head = document.createElement('div')
      head.className = 'fv-detail-group-title'
      head.textContent = group.title
      container.append(head)
    }
    for (const [label, value] of group.rows) {
      const row = document.createElement('div')
      const term = document.createElement('dt')
      term.textContent = label
      const detail = document.createElement('dd')
      detail.textContent = displayValue(value, maxLength)
      row.append(term, detail)
      container.append(row)
      count += 1
    }
  }
  container.hidden = count === 0
}

export function renderDetailRows(
  container: HTMLElement,
  rows: Array<[string, string]>,
  title?: string,
): void {
  renderDetailGroups(container, [{ title, rows }])
}
