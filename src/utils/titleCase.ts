import { Children, type ReactNode } from 'react'

/** Capitalize the first letter of every word. Skips emails and URLs. */
export function titleCaseText(value: string): string {
  if (!value) return value
  if (value.includes('@') || /https?:\/\//i.test(value)) return value
  return value.replace(/(^|[\s/\\(_\-–—•·|,])([a-z])/g, (_match, prefix: string, char: string) => prefix + char.toUpperCase())
}

export function titleCaseNode(node: ReactNode): ReactNode {
  if (typeof node === 'string') return titleCaseText(node)
  if (node == null || typeof node === 'boolean' || typeof node === 'number') return node
  return Children.map(node, (child) => {
    if (typeof child === 'string') return titleCaseText(child)
    return child
  })
}
