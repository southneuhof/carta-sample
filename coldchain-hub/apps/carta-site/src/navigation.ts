const start = [
  { id: 'start', icon: 'M3 10.5 12 3l9 7.5V21H3zm6 10.5v-7h6v7' },
  { id: 'products', icon: 'm3 7 9-4 9 4v10l-9 4-9-4zm0 0 9 4 9-4m-9 4v10M7.5 5 16 9' },
  { id: 'agents', icon: 'm10 4 2.5 6.5L19 13l-6.5 2.5L10 22l-2.5-6.5L1 13l6.5-2.5ZM19 2v6m-3-3h6' },
  { id: 'concepts', icon: 'M3 3h7v7H3zm11 0h7v7h-7zM3 14h7v7H3zm11 0h7v7h-7z' },
]

const sections = [
  {
    title: 'Agent workflow',
    pages: ['workflow/design', 'workflow/extend', 'workflow/verify', 'workflow/skills', 'workflow/update', 'users'],
  },
  {
    title: 'Sprindle',
    pages: ['sprindle', 'sprindle/overview', 'sprindle/routes', 'sprindle/queries', 'sprindle/access', 'sprindle/openapi'],
  },
  {
    title: 'Loom',
    pages: ['loom', 'loom/resources', 'loom/views', 'loom/forms', 'loom/relationships', 'loom/navigation', 'loom/files', 'loom/exports'],
  },
  {
    title: 'Reference',
    pages: ['reference/cli', 'http', 'reference/endpoints', 'reference/sprindle', 'reference/loom', 'reference/spool', 'reference/glossary'],
  },
]

const external = 'M5 19 18 6M6 6h12v12'

export function docsNavigation(titles: Record<string, string>) {
  const page = (id: string) => {
    if (!titles[id]) throw new Error(`Missing guide: ${id}`)
    return { id, href: id === 'start' ? '/docs/' : `/docs/${id}/`, title: titles[id] }
  }
  const guides = start.map(({ id, icon }) => ({ ...page(id), icon }))
  const groups = sections.map(({ title, pages }) => ({ title, links: pages.map(page) }))
  const pages = [...guides, ...groups.flatMap(group => group.links.map(link =>
    link.title === 'About' ? { ...link, title: `About ${group.title}` } : link
  ))]
  const navigation = [
    ...guides,
    ...groups,
    { title: 'Loom M3', href: 'https://loom-m3.southneuhof.tech/', icon: external },
    { title: 'GitHub', href: 'https://github.com/southneuhof/carta', icon: external },
  ]
  return { navigation, pages }
}
