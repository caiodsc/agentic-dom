const { findVariable, elementName, renderedElement, getAttr, hasSpread, hasAttrValue, expressionValue, walk, crowded } = require("../jsx.js");
const { resolveKind } = require("../elements.js");
const { hasContent } = require("../components.js");

const NAME_ATTRS = ["aria-label", "aria-labelledby", "title"];
const DEFAULT_ICON_PATTERN = "^Icon[A-Z]|Icon$";
const ICON_PACKAGE = /^lucide-react(\/|$)/;
// A picture of a person says nothing about what the button does.
const AVATAR = /Avatar$/;
const COMPONENT_TYPE = /^(FC|FunctionComponent)$/;
const CLICKABLE_TAGS = new Set(["div", "span"]);

const nameParts = (opening) => elementName(opening).split(".");
const isTooltip = (opening) => {
  const [last, owner] = nameParts(opening).reverse();
  return last === "Tooltip" || (owner === "Tooltip" && last === "Root");
};
// A handler that only stops the click from reaching a parent does nothing an agent would click for.
function onlyStopsClick(opening) {
  const handler = getAttr(opening, "onClick").value.expression;
  if (!/^(ArrowFunctionExpression|FunctionExpression)$/.test(handler?.type)) return false;
  const { body } = handler;
  const call = body.type === "BlockStatement" ? (body.body.length === 1 ? body.body[0].expression : null) : body;
  return call?.type === "CallExpression" && call.callee.property?.name === "stopPropagation";
}

// A div or span with a click handler and no role is no control at all to an agent.
const isClickable = (opening) =>
  CLICKABLE_TAGS.has(elementName(opening)) && !getAttr(opening, "role") && hasAttrValue(opening, "onClick") && !onlyStopsClick(opening);

const isTooltipContent = (opening) => {
  const [last, owner] = nameParts(opening).reverse();
  return /^Tooltip(Content|Popup)$/.test(last) || (owner === "Tooltip" && /^(Content|Popup|Portal)$/.test(last));
};

/** @type {import('eslint').Rule.RuleModule} */
module.exports = {
  meta: {
    type: "problem",
    docs: {
      description: "Require buttons, links and clickable elements that show only an icon to have a name",
      url: "https://github.com/caiodsc/agentic-dom/blob/main/docs/rules/icon-button-has-name.md",
    },
    schema: [
      {
        type: "object",
        properties: { iconPattern: { type: "string", minLength: 1 } },
        additionalProperties: false,
      },
    ],
    messages: {
      noName:
        "This {{kind}} shows only an icon and has no name. An agent sees a {{kind}} with no name and cannot tell what it does. Add aria-label with what it does.",
      noNameAmongUnnamed:
        "This {{kind}} shows only an icon and has no name, and other {{kind}}s with no name sit beside it. An agent cannot tell these {{kind}}s apart, so it has to click one to find out what it does. Add aria-label with what each one does.",
      nameFromOptionalProp:
        "This {{kind}} shows only an icon, and its name comes only from a prop that callers may leave out. When one does, an agent sees a {{kind}} with no name and cannot tell what it does. Give the prop a default or make it required.",
      clickableNoName:
        "This element reacts to a click and shows only an icon, but it is not a button and has no name. An agent sees something it can click and cannot tell what it does. Make it a <button> with aria-label saying what it does.",
    },
  },

  create(context) {
    const iconPattern = new RegExp(context.options[0]?.iconPattern ?? DEFAULT_ICON_PATTERN);

    function isIcon(element) {
      const name = elementName(element.openingElement);
      const def = findVariable(context.sourceCode.getScope(element), name.split(".")[0])?.defs[0];
      if (name === "svg" || (def?.type === "ImportBinding" && ICON_PACKAGE.test(def.parent.source.value))) return true;
      const last = name.split(".").pop();
      return (name.includes(".") || /^[A-Z]/.test(name)) && (iconPattern.test(last) || AVATAR.test(last));
    }

    // Icons a child shows: 0 for nothing, null when it may show something else.
    // With oneBranch, a ternary with an icon branch counts that branch, since the button shows it in some state.
    function iconsIn(node, oneBranch) {
      if (node.type === "JSXExpressionContainer") return iconsIn(node.expression, oneBranch);
      if (node.type === "JSXFragment") return iconsInAll(node.children, oneBranch);
      if (node.type === "JSXText") return node.value.trim() === "" ? 0 : null;
      if (node.type === "JSXElement") return isIcon(node) ? 1 : null;
      if (node.type === "JSXEmptyExpression") return 0;
      if (node.type === "ConditionalExpression") {
        const [a, b] = [iconsIn(node.consequent, oneBranch), iconsIn(node.alternate, oneBranch)];
        if (oneBranch && (a > 0 || b > 0)) return Math.max(a, b);
        return a === null || b === null ? null : Math.max(a, b);
      }
      if (node.type === "LogicalExpression" && node.operator === "&&") return iconsIn(node.right, oneBranch);
      const value = expressionValue(node);
      return value == null || typeof value === "boolean" || value === "" ? 0 : null;
    }

    function iconsInAll(children, oneBranch) {
      let icons = 0;
      for (const child of children) {
        const n = iconsIn(child, oneBranch);
        if (n === null) return null;
        icons += n;
      }
      return icons;
    }

    // The tooltip sits around the button or around its parent, as with a trigger that uses asChild.
    function showsTooltipText(opening) {
      let n = opening.parent.parent;
      for (let depth = 0; depth < 2 && n?.type === "JSXElement"; depth++, n = n.parent) {
        if (!isTooltip(n.openingElement)) continue;
        return n.children.some((c) => c.type === "JSXElement" && isTooltipContent(c.openingElement) && hasContent(c));
      }
      return false;
    }

    const keyName = (key) => key.name ?? key.value;

    function members(type, scope) {
      if (type?.type === "TSTypeLiteral") return type.members;
      if (type?.type !== "TSTypeReference" || type.typeName.type !== "Identifier") return null;
      const node = findVariable(scope, type.typeName.name)?.defs[0]?.node;
      if (node?.type === "TSInterfaceDeclaration") return node.body.body;
      return node?.type === "TSTypeAliasDeclaration" ? members(node.typeAnnotation, scope) : null;
    }

    // A prop its type marks optional and that has no default may be missing, so a name from it alone names nothing.
    function fromOptionalProp(opening, name) {
      const { value } = getAttr(opening, name);
      if (value?.type !== "JSXExpressionContainer" || value.expression.type !== "Identifier") return false;
      const scope = context.sourceCode.getScope(opening);
      const def = findVariable(scope, value.expression.name)?.defs[0];
      const property = def?.type === "Parameter" ? def.name.parent : null;
      if (property?.type !== "Property" || property.parent !== def.node.params[0]) return false;
      const declarator = def.node.parent.type === "VariableDeclarator" ? def.node.parent.id : null;
      const owner = findVariable(scope, (def.node.id ?? declarator)?.name);
      if (owner?.references.some((r) => r.identifier.parent.property?.name === "defaultProps")) return false;
      const declared = declarator?.typeAnnotation?.typeAnnotation;
      const component = declared?.type === "TSTypeReference" && COMPONENT_TYPE.test(declared.typeName.right?.name ?? declared.typeName.name);
      const type = property.parent.typeAnnotation?.typeAnnotation ?? (component ? declared.typeArguments?.params[0] : null);
      return Boolean(members(type, scope)?.some((m) => m.type === "TSPropertySignature" && m.optional && keyName(m.key) === keyName(property.key)));
    }

    const unnamed = { button: [], link: [] };
    return {
      "Program:exit"() {
        for (const [kind, openings] of Object.entries(unnamed)) {
          const together = crowded(openings.map((opening) => opening.parent), context.sourceCode);
          for (const opening of openings) {
            context.report({ node: opening, messageId: together.has(opening.parent) ? "noNameAmongUnnamed" : "noName", data: { kind } });
          }
        }
      },
      JSXOpeningElement(opening) {
        const parts = [opening, renderedElement(opening)].filter(Boolean);
        const kinds = parts.map((part) => resolveKind(part, context));
        const kind = Object.keys(unnamed).find((k) => kinds.includes(k)) ?? (!kinds[0] && isClickable(opening) ? "clickable" : null);
        if (!kind) return;
        // A spread may carry a name, but a tooltip that shows text means the author put the name there instead.
        if (parts.some(hasSpread) && !showsTooltipText(opening)) return;
        const names = parts.flatMap((part) => NAME_ATTRS.filter((name) => hasAttrValue(part, name)).map((name) => [part, name]));
        if (names.some(([part, name]) => !fromOptionalProp(part, name))) return;
        const children = opening.parent.children;
        // Two ternaries may share a condition, so their branches cannot be paired freely.
        let ternaries = 0;
        for (const child of children) {
          walk(child, context.sourceCode.visitorKeys, (n) => {
            if (n.type === "JSXOpeningElement") return false;
            if (n.type === "ConditionalExpression") ternaries += 1;
            return undefined;
          });
        }
        if (!(iconsInAll(children, ternaries === 1) > 0)) return;
        if (kind === "clickable") {
          if (!names.length) context.report({ node: opening, messageId: "clickableNoName" });
          return;
        }
        if (names.length) context.report({ node: opening, messageId: "nameFromOptionalProp", data: { kind } });
        else unnamed[kind].push(opening);
      },
    };
  },
};
