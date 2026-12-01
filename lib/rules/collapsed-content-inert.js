const { elementName, getAttr, hasSpread, DYNAMIC, attrValue, expressionValue, isOn } = require("../jsx.js");

const DEFAULT_COLLAPSE_CLASSES = ["max-h-0", "h-0"];

const rendersNothing = (child) => {
  if (child.type === "JSXText") return !child.value.trim();
  if (child.type !== "JSXExpressionContainer") return false;
  if (child.expression.type === "JSXEmptyExpression") return true;
  const value = expressionValue(child.expression);
  return child.expression.type !== "Identifier" && (value == null || typeof value === "boolean" || value === "");
};

const stringOf = (node) => {
  if (node?.type === "Literal" && typeof node.value === "string") return node.value;
  if (node?.type === "TemplateLiteral") return node.quasis.map((q) => q.value.cooked).join(" ");
  return null;
};

/** @type {import('eslint').Rule.RuleModule} */
module.exports = {
  meta: {
    type: "problem",
    docs: {
      description: "Require content that collapses to zero height to be inert while collapsed",
      url: "https://github.com/caiodsc/agentic-dom/blob/main/docs/rules/collapsed-content-inert.md",
    },
    schema: [
      {
        type: "object",
        properties: { collapseClasses: { type: "array", items: { type: "string", minLength: 1 }, minItems: 1 } },
        additionalProperties: false,
      },
    ],
    messages: {
      notInert:
        "This <{{element}}> collapses to zero height in some states but stays in the page. An agent still reads what is inside and can try to click it. Add the invisible class next to the collapse class, which hides it from every agent and the keyboard while collapsed, or inert while it is collapsed, which some agent tools still list.",
    },
  },

  create(context) {
    const collapseClasses = new Set(context.options[0]?.collapseClasses ?? DEFAULT_COLLAPSE_CLASSES);
    // `invisible` next to the collapse class takes the content out of the accessibility tree and Playwright's snapshot, so that part does not count.
    const collapses = (node) => {
      const classes = stringOf(node)?.split(/\s+/) ?? [];
      return classes.some((c) => collapseClasses.has(c)) && !classes.includes("invisible");
    };

    // "always" when the value always has a collapse class, "sometimes" when only some states do, null when none do.
    function collapseState(node) {
      switch (node?.type) {
        case "ConditionalExpression": {
          const [yes, no] = [node.consequent, node.alternate].map(collapseState);
          return yes === no ? yes : "sometimes";
        }
        case "LogicalExpression":
          return node.operator === "&&" && collapseState(node.right) ? "sometimes" : null;
        case "BinaryExpression":
          return sometimes([node.left, node.right]);
        case "TemplateLiteral":
          return sometimes(node.expressions) ?? (collapses(node) ? "always" : null);
        case "CallExpression":
          return sometimes(node.arguments);
        case "ArrayExpression":
          return sometimes(node.elements);
        case "ObjectExpression":
          return node.properties.some((p) => p.type === "Property" && collapses(p.key) && expressionValue(p.value) === DYNAMIC) ? "sometimes" : null;
        default:
          return collapses(node) ? "always" : null;
      }
    }

    const sometimes = (nodes) => (nodes.some((node) => collapseState(node) === "sometimes") ? "sometimes" : null);

    return {
      JSXOpeningElement(opening) {
        const element = elementName(opening);
        const empty = opening.parent.children.every(rendersNothing);
        if (!/^[a-z][a-z0-9-]*$/.test(element) || empty || hasSpread(opening)) return;
        const value = getAttr(opening, "className")?.value;
        if (value?.type !== "JSXExpressionContainer") return;
        if (collapseState(value.expression) !== "sometimes" || ["inert", "hidden"].some((name) => isOn(attrValue(getAttr(opening, name))))) return;
        context.report({ node: opening, messageId: "notInert", data: { element } });
      },
    };
  },
};
