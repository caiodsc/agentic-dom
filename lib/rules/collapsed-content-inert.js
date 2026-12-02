const { elementName, getAttr, hasSpread, DYNAMIC, attrValue, expressionValue, isOn } = require("../jsx.js");
const { hiddenClass } = require("../components.js");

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
    // `invisible` or `hidden` next to the collapse class takes the content out of the accessibility tree and Playwright's snapshot, so that part does not count.
    const collapses = (node) => {
      const classes = stringOf(node)?.split(/\s+/) ?? [];
      return classes.some((c) => collapseClasses.has(c)) && !classes.includes("invisible") && !hiddenClass(classes);
    };

    // "always" when the value always has a collapse class, "sometimes" when only some states do, null when none do or the rule can't follow it.
    function collapseState(node) {
      switch (node?.type) {
        case "ConditionalExpression": {
          const [yes, no] = [node.consequent, node.alternate].map(collapseState);
          return yes === no ? yes : "sometimes";
        }
        case "LogicalExpression":
          return node.operator === "&&" && collapseState(node.right) ? "sometimes" : null;
        case "BinaryExpression":
          return combine([node.left, node.right].map(collapseState));
        case "TemplateLiteral":
          return combine([...node.expressions.map(collapseState), collapses(node) ? "always" : null]);
        case "CallExpression":
          return combine(node.arguments.map(collapseState));
        case "ArrayExpression":
          return combine(node.elements.map(collapseState));
        case "ObjectExpression":
          return combine(node.properties.filter((p) => p.type === "Property" && collapses(p.key)).map((p) => {
            const value = expressionValue(p.value);
            return value === DYNAMIC ? "sometimes" : value ? "always" : null;
          }));
        default:
          return collapses(node) ? "always" : null;
      }
    }

    // Parts of one class list add up, so a part that always collapses makes the whole list always collapse.
    const combine = (states) => (states.includes("always") ? "always" : states.includes("sometimes") ? "sometimes" : null);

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
