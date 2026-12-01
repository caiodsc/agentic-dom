# collapsed-content-inert

Flags an element that collapses to zero height but keeps its content in the page.

## Why

A collapsed panel with `max-h-0` hides its content from the eye only. The buttons and links inside stay in the accessibility tree and in the tab order. An agent reads that tree, takes those buttons as visible and tries to click one the person cannot see. `inert` takes the content out of both while the panel is collapsed. Some agent tools, like Playwright's page snapshot, list what is drawn and ignore `inert`. The `invisible` class sets `visibility: hidden` and the `hidden` class sets `display: none`, which take the content out for those tools too. `aria-hidden` alone does not pass, because the buttons inside can still take focus.

## Fails

```jsx
<div className={isCollapsed ? "max-h-0 overflow-hidden" : "max-h-96"}>
  <button onClick={approve}>Approve</button>
</div>
```

## Passes

```jsx
<div className={isCollapsed ? "max-h-0 overflow-hidden" : "max-h-96"} inert={isCollapsed}>
  <button onClick={approve}>Approve</button>
</div>
```

```jsx
<div className={isCollapsed ? "max-h-0 overflow-hidden invisible" : "max-h-96"}>
  <button onClick={approve}>Approve</button>
</div>
```

The `hidden` attribute also passes. The `invisible` or `hidden` class passes only in the same class string as the collapse class. A `hidden` class that a variant like `md:block` or an important class like `block!` shows again does not pass. Tailwind's important marker counts in both forms, like `md:!block` or `md:block!`, and an important `hidden` gives way only to an important class. A variant for a pseudo-element or for the children, like `before:block`, `*:block` or `[&>*]:block`, styles another element, so it does not show the element again. An arbitrary variant styles another element when a space (`_`), `>`, `+`, `~` or `::` comes after its `&`. The rule reads the class value through ternaries, `&&`, template literals, string concatenation and class helpers like `clsx`, `cn` or `twMerge`, including their arrays and objects.

## Not reported

- Code the rule can't follow, like a spread (`{...props}`) on the element, even with attributes after it, a class from a variable (`className={classes}`) or a collapse class after `||` (`c || "h-0"`).
- A component, like `<Panel>` or `<motion.div>`, since the rule can't tell whether it passes `inert` on.
- An element with no content, or only what React renders as nothing (`{null}`, `{false}`, a comment), or one that is always collapsed (`className="h-0"`), even when another part adds a condition (`cn("h-0", c && "max-h-0")`).
- An `inert` or `hidden` with any condition, even the opposite one, like `inert={open}` on a panel that collapses when `!open`. The rule does not check which state it follows.
- A class that collapses only at some screen sizes, like `md:max-h-0`.
- A child with the `visible` class inside a collapsed element that has `invisible`, even though that child shows again.
- An `invisible` class that a variant like `md:visible` shows again, next to the collapse class.
- Content hidden another way, like `opacity-0` alone.

## Options

- `collapseClasses` (default `["max-h-0", "h-0"]`): the class names that collapse an element, matched as whole classes, so `min-h-0` and `h-0.5` do not match.
