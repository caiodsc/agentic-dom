# icon-button-has-name

Flags a button, a link or a clickable element that shows only an icon and has no name.

## Why

An agent reads a button by its name. A button that shows only an icon has none, so the agent sees an unnamed button and cannot tell whether it closes, deletes or edits. A name says what the button does. A link that shows only an icon has the same problem, so the agent cannot tell where it goes. A `<div>` or `<span>` with a click handler is worse: the agent sees something it can click, with no name and not even the role of a button.

## Fails

```jsx
<button onClick={remove}>
  <TrashIcon />
</button>
```

```jsx
<a href="/settings">
  <SettingsIcon />
</a>
```

```jsx
<div onClick={remove} className="cursor-pointer">
  <TrashIcon />
</div>
```

A clickable element is a `<div>` or `<span>` with `onClick` and no `role`. Its message asks for a `<button>` with `aria-label`. A name on it, like `title` or `aria-label`, passes, since the agent then sees what it does.

A link is an `<a>` with an `href`, a component whose name ends in `Link`, an element with `role="link"`, or a component the `components` setting maps to `link`. What this page says about buttons holds for links too.

A name that comes only from a prop fails too when the props type marks that prop optional and gives it no default, in the parameter or in `defaultProps`, since a caller can leave it out:

```tsx
function RemoveButton({ label }: { label?: string }) {
  return (
    <button onClick={remove} aria-label={label}>
      <TrashIcon />
    </button>
  );
}
```

This has its own message, which asks for a default or a required prop. The rule reads the type on the props parameter, or the `FC` or `FunctionComponent` type of the component, written inline or as a `type` or `interface` in the same file. It does not see the callers, so it reports the component even when every caller passes the prop.

## Passes

```jsx
<button onClick={remove} aria-label="Delete">
  <TrashIcon />
</button>
```

`aria-labelledby` and `title` also count, since the browser uses a `title` as the name when nothing else names the button. A name on the icon does not, like `<CloseIcon aria-label="Close" />` or an `<svg>` with a `<title>` child, since it reaches the button only when the icon passes it on.

A button counts as icon-only when every child is an icon or blank text, also inside a fragment (`<>…</>`), and in each branch of `a ? b : c` or the right side of `a && b`. `null`, `undefined`, `true`, `false` and `""` count as blank, since React shows nothing for them. When the button has a single `a ? b : c`, one branch with only icons is enough, so `{open ? <ChevronUpIcon /> : "Close"}` is reported: it has no name while open. An icon is an `<svg>`, a component brought in with `import` from `lucide-react`, or a component whose name matches `iconPattern`. A component whose name ends in `Avatar` counts as an icon too, since a picture of a person says nothing about what the button does. A component with `render={<Button />}`, as in Base UI, counts as that button around its own children, so `<TooltipTrigger render={<Button />}><EditIcon /></TooltipTrigger>` is reported too. A name or a spread on either element counts, also when the component is a button itself, since both reach the element it renders. A spread does not count when the button is the trigger of a tooltip that shows text, since a tooltip's text never names its trigger and shows that nothing else does:

```jsx
<Tooltip>
  <TooltipTrigger render={<Button {...props} />}>
    <TrashIcon />
  </TooltipTrigger>
  <TooltipContent>Delete</TooltipContent>
</Tooltip>
```

This is reported. A tooltip counts when it is a `Tooltip` or `Tooltip.Root` around the trigger or around the trigger's parent, with a `TooltipContent`, `TooltipPopup`, `Tooltip.Content`, `Tooltip.Popup` or `Tooltip.Portal` that holds text or an expression. The rule does not see a name that a caller passes through the spread, so `<DeleteButton aria-label="Delete" />` still reports the button inside `DeleteButton`. Write the name on the button itself.

When another button this rule reports sits in the same HTML element, with only components, fragments or conditions between them, the message says so. It says so too for a button inside a `.map` callback, written in the call or passed by its name, since its copies sit side by side. An agent cannot tell such buttons apart without clicking one, so they are the ones to name first. Only buttons in the same file count. Two buttons on opposite sides of one `a ? b : c` or `if`, or returned by different `return`s, are never on the page together, so they are not neighbors. This only picks between two messages for the same report, so the check stays simple: a button stored in a variable counts where it is written, and two conditions that exclude each other, like `open && …` and `!open && …`, still count as neighbors.

## Not reported

- Code the rule can't follow, like a spread (`{...props}`) on the button outside a tooltip that shows text, even with attributes after it, a child written as any other expression (`{label}`, `{icon || <CloseIcon />}`), more than one `a ? b : c` whose branches mix icons and text, an icon inside another element (`<span><CloseIcon /></span>`), an icon passed as a prop (`<IconButton icon={<CloseIcon />} />`), a button with no children, or a name from a prop whose type comes from another file, from a helper like `Partial<Props>` or from `A & B`, or that is read as `props.label`.
- An icon component from another source whose name does not match `iconPattern`, like a local `<Trash2 />` or one from `require("lucide-react")`.
- An `aria-labelledby` id that no element has, or an element with no text. The rule checks that the button points at a name, not that the name exists or what it says.
- An `<a>` with no `href`, since it is not a link.
- A clickable element other than a `<div>` or `<span>`, like an `<li>` or an `<a>` with no `href`, or one whose `onClick` only calls `stopPropagation()`, since that click does nothing on its own.

## Options

- `iconPattern` (default `^Icon[A-Z]|Icon$`): a regular expression for the last part of an icon component's name, so `CloseIcon`, `IconTrash`, `Icons.CloseIcon` and `icons.CloseIcon` match.
