// Emberfall's own lint rules (an oxlint JS plugin): the CLAUDE.md naming conventions, and no lint-disable
// comment without a reason. Every message says how to fix the problem.

const CAMEL_CASE = /^(_|_?[a-z][a-zA-Z0-9]*)$/;
const PASCAL_CASE = /^[A-Z][a-zA-Z0-9]*$/;
const UPPER_SNAKE = /^[A-Z][A-Z0-9]*(_[A-Z0-9]+)*$/;

/** Every plain name bound by a declaration pattern: `a`, `{ a, b: c }`, `[a, ...rest]`, `a = 1`. */
function collectBoundNames(pattern, names = []) {
  if (!pattern) return names;
  if (pattern.type === 'Identifier') names.push(pattern);
  else if (pattern.type === 'ObjectPattern') {
    for (const property of pattern.properties)
      collectBoundNames(property.type === 'RestElement' ? property.argument : property.value, names);
  } else if (pattern.type === 'ArrayPattern') for (const element of pattern.elements) collectBoundNames(element, names);
  else if (pattern.type === 'RestElement') collectBoundNames(pattern.argument, names);
  else if (pattern.type === 'AssignmentPattern') collectBoundNames(pattern.left, names);
  else if (pattern.type === 'TSParameterProperty') collectBoundNames(pattern.parameter, names);
  return names;
}

const namingConvention = {
  meta: { type: 'suggestion' },
  create(context) {
    const report = (node, name, expected) =>
      context.report({
        node,
        message:
          `"${name}" should be ${expected} (CLAUDE.md "Naming"). Rename it with the TypeScript compiler ` +
          `(ts-morph), not a text replace, so every use follows.`,
      });
    const expectCamel = (identifier) => {
      if (!CAMEL_CASE.test(identifier.name)) report(identifier, identifier.name, 'camelCase, like attackWindupTime');
    };
    const expectPascal = (identifier) => {
      if (identifier && !PASCAL_CASE.test(identifier.name))
        report(identifier, identifier.name, 'PascalCase, like EnemyStats');
    };
    const checkParameters = (node) => {
      for (const parameter of node.params) for (const name of collectBoundNames(parameter)) expectCamel(name);
    };
    return {
      VariableDeclarator(node) {
        const isConst = node.parent.kind === 'const';
        for (const identifier of collectBoundNames(node.id)) {
          const { name } = identifier;
          if (CAMEL_CASE.test(name)) continue;
          if (isConst && (UPPER_SNAKE.test(name) || PASCAL_CASE.test(name))) continue;
          report(identifier, name, isConst ? 'camelCase, or UPPER_SNAKE for a true constant' : 'camelCase');
        }
      },
      FunctionDeclaration(node) {
        if (node.id) expectCamel(node.id);
        checkParameters(node);
      },
      FunctionExpression: checkParameters,
      ArrowFunctionExpression: checkParameters,
      CatchClause(node) {
        for (const name of collectBoundNames(node.param)) expectCamel(name);
      },
      ClassDeclaration: (node) => expectPascal(node.id),
      ClassExpression: (node) => expectPascal(node.id),
      TSInterfaceDeclaration: (node) => expectPascal(node.id),
      TSTypeAliasDeclaration: (node) => expectPascal(node.id),
      TSEnumDeclaration: (node) => expectPascal(node.id),
      MethodDefinition(node) {
        if (!node.computed && node.key.type === 'Identifier' && node.kind !== 'constructor') expectCamel(node.key);
      },
      PropertyDefinition(node) {
        if (node.computed || node.key.type !== 'Identifier') return;
        const isStaticConstant = node.static && node.readonly && UPPER_SNAKE.test(node.key.name);
        if (!isStaticConstant) expectCamel(node.key);
      },
    };
  },
};

const DISABLE_COMMENT = /^\s*(eslint|oxlint)-disable(-next-line|-line)?\b/;
const HAS_REASON = /\s--\s*\S/;

const disableNeedsReason = {
  meta: { type: 'problem' },
  create(context) {
    return {
      Program() {
        for (const comment of context.sourceCode.getAllComments()) {
          if (!DISABLE_COMMENT.test(comment.value) || HAS_REASON.test(comment.value)) continue;
          context.report({
            node: comment,
            message:
              'A lint-disable comment needs a reason after " -- ", like `// oxlint-disable-next-line id-length -- ' +
              'x/y/z of a vector`. Better still, fix the code so the comment is not needed.',
          });
        }
      },
    };
  },
};

export default {
  meta: { name: 'emberfall' },
  rules: { 'naming-convention': namingConvention, 'disable-needs-reason': disableNeedsReason },
};
