const routeFactoryNames = new Set(['defineRoute', 'list', 'detail', 'create', 'update', 'deleteRoute'])

function propertyName(node) {
  if (node.type === 'Property' && !node.computed) return node.key.name ?? node.key.value
}

function routeBindings() {
  const bindings = new Map()
  function called(node) {
    if (node?.type === 'CallExpression' && node.callee.type === 'Identifier') return bindings.get(node.callee.name)
  }
  function ImportDeclaration({ source, specifiers }) {
    for (const specifier of specifiers) {
      if (specifier.type !== 'ImportSpecifier') continue
      const name = specifier.imported.name ?? specifier.imported.value
      const applies = name === 'requirePermission' ? source.value.endsWith('/identity') : source.value === '@southneuhof/sprindle'
      if (applies) bindings.set(specifier.local.name, name)
    }
  }
  function VariableDeclarator({ id, init }) {
    if (id.type !== 'ObjectPattern' || called(init) !== 'forScope') return
    for (const property of id.properties) {
      const name = propertyName(property)
      if (routeFactoryNames.has(name) && property.value.type === 'Identifier') bindings.set(property.value.name, name)
    }
  }
  return { called, visitors: { ImportDeclaration, VariableDeclarator } }
}

function insideList(node, option, called) {
  for (let current = node.parent; current; current = current.parent) {
    if (propertyName(current) !== option) continue
    const object = current.parent
    if (object.type === 'ObjectExpression' && called(object.parent) === 'list' && object.parent.arguments[0] === object) return true
  }
  return false
}

function member(node) {
  if (node.type === 'MemberExpression' && !node.computed && node.property.type === 'Identifier') return node.property.name
}

export const routeAuthorization = {
  meta: {
    type: 'problem',
    schema: [],
    messages: {
      missingAuthorize: 'Route factories must declare authorize.',
      redundantAuthenticated: 'Permission guards already authenticate; remove authenticated().',
    },
  },
  create(context) {
    const path = context.getFilename().replaceAll('\\', '/')
    if (path.endsWith('.spec.ts') || /\/routes\/(?:health|openapi\.json|api\/auth\/.+)\/\+server\.ts$/.test(path)) return {}
    const { called, visitors } = routeBindings()
    return {
      ...visitors,
      CallExpression(node) {
        const factory = called(node)
        if (!routeFactoryNames.has(factory)) return
        const [options] = node.arguments
        const properties = options?.type === 'ObjectExpression' ? options.properties : []
        const authorize = properties.find(property => propertyName(property) === 'authorize')
        const permission = properties.some(property => property.type === 'SpreadElement' && called(property.argument) === 'requirePermission')
        if (!authorize) {
          if (permission || (factory === 'defineRoute' && path.includes('/routes/(authenticated)/'))) return
          context.report({ node, messageId: 'missingAuthorize' })
        } else if (permission && authorize.value.type === 'ArrayExpression') {
          const guard = authorize.value.elements.find(element => called(element) === 'authenticated')
          if (guard) context.report({ node: guard, messageId: 'redundantAuthenticated' })
        }
      },
    }
  },
}

export const routePrimitives = {
  meta: {
    type: 'problem',
    schema: [],
    messages: {
      requestJson: 'Declare the JSON schema in the route input.',
      imperativeDefaultSort: 'Declare the default sort in the scope read options.',
      listResponseJson: 'Use list({ enrich }) instead of parsing args.response.json() in a list after hook.',
    },
  },
  create(context) {
    if (!/(^|\/)src\/routes\//.test(context.getFilename().replaceAll('\\', '/'))) return {}
    const { called, visitors } = routeBindings()
    return {
      ...visitors,
      CallExpression(node) {
        if (member(node.callee) !== 'json') return
        const object = member(node.callee.object)
        if (object === 'req') context.report({ node, messageId: 'requestJson' })
        if (object === 'response' && insideList(node, 'after', called)) context.report({ node, messageId: 'listResponseJson' })
      },
      AssignmentExpression(node) {
        const { left, operator } = node
        if (operator !== '??=' || member(left) !== 'sort' || left.object.type !== 'Identifier' || left.object.name !== 'query') return
        if (insideList(node, 'before', called)) context.report({ node, messageId: 'imperativeDefaultSort' })
      },
    }
  },
}

export default {
  meta: { name: 'carta' },
  rules: {
    'route-authorization': routeAuthorization,
    'route-primitives': routePrimitives,
  },
}
