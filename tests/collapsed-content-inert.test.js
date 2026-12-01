import { ruleTester } from "./setup.js";
import rule from "../lib/rules/collapsed-content-inert.js";

const reported = (element = "div") => [{ messageId: "notInert", data: { element } }];

ruleTester.run("collapsed-content-inert", rule, {
  valid: [
    `<div className={open ? "max-h-96" : "max-h-0"} inert={!open}>{children}</div>`,
    { name: "inert with no value", code: `<div className={c ? "h-0" : ""} inert>{children}</div>` },
    { name: "hidden", code: `<div className={c ? "h-0" : ""} hidden={c}>{children}</div>` },
    { name: "invisible next to the collapse class", code: `<div className={c ? "max-h-0 invisible" : "max-h-96"}>{children}</div>` },
    { name: "spread may set inert", code: `<div {...props} className={c ? "h-0" : ""}>{children}</div>` },
    { name: "component, which may not pass inert on", code: `<Panel className={c ? "h-0" : ""}>{children}</Panel>` },
    { name: "member element", code: `<motion.div className={c ? "h-0" : ""}>{children}</motion.div>` },
    { name: "no content", code: `<div className={c ? "h-0" : ""} />` },
    { name: "only things React renders as nothing inside", code: `<div className={c ? "h-0" : ""}>{/* later */}{null}{false}{""}{void 0}</div>` },
    { name: "object keys set to a fixed value", code: `<div className={clsx({ "h-0": true, "max-h-0": false })}>{children}</div>` },
    { name: "inert on the opposite condition", code: `<div className={open ? "h-96" : "h-0"} inert={open}>{children}</div>` },
    { name: "only whitespace inside", code: `<div className={c ? "h-0" : ""}>
    </div>` },
    { name: "always collapsed", code: `<div className="h-0 w-full">{children}</div>` },
    { name: "collapsed on both sides", code: `<div className={c ? "max-h-0" : "h-0"}>{children}</div>` },
    { name: "no collapse class", code: `<div className={c ? "flex" : "hidden"}>{children}</div>` },
    { name: "similar class names", code: `<div className={c ? "min-h-0 h-0.5" : "md:max-h-0"}>{children}</div>` },
    { name: "opacity only", code: `<div className={c ? "opacity-0" : "opacity-100"}>{children}</div>` },
    { name: "class from a variable", code: `<div className={classes}>{children}</div>` },
    { name: "collapse class on the falsy side of ||", code: `<div className={c || "h-0"}>{children}</div>` },
    { name: "object keys that are not collapse classes", code: `<div className={cn({ [key]: c, flex: c, ...rest })}>{children}</div>` },
    { name: "collapse after ||", code: `<div className={x || (c ? "h-0" : "")}>{children}</div>` },
    { name: "other collapse classes set", code: `<div className={c ? "h-0" : ""}>{children}</div>`, options: [{ collapseClasses: ["collapsed"] }] },
  ],
  invalid: [
    { name: "invisible only on the open side", code: `<div className={c ? "h-0" : "invisible"}>{children}</div>`, errors: reported() },
    {
      code: `<div className={isCollapsed ? "max-h-0 opacity-0" : "max-h-none"}>{children}</div>`,
      errors: reported(),
    },
    { name: "collapsed on the false side", code: `<div className={expanded ? "max-h-96" : "max-h-0"}>{children}</div>`, errors: reported() },
    { name: "negated condition", code: `<section className={!open ? "max-h-96" : "h-0"}>{children}</section>`, errors: reported("section") },
    { name: "&&", code: `<div className={collapsed && "h-0"}>{children}</div>`, errors: reported() },
    { name: "template literal", code: "<div className={`overflow-hidden ${c ? `max-h-0` : \"max-h-96\"}`}>{children}</div>", errors: reported() },
    { name: "template literals on both sides", code: "<div className={c ? `h-0` : `flex`}>{children}</div>", errors: reported() },
    { name: "class helper", code: `<div className={twMerge("overflow-hidden", c ? "max-h-0" : "max-h-96")}>{children}</div>`, errors: reported() },
    { name: "array", code: `<div className={cn(["overflow-hidden", c && "h-0"])}>{children}</div>`, errors: reported() },
    { name: "object", code: `<div className={clsx({ "max-h-0": collapsed })}>{children}</div>`, errors: reported() },
    { name: "key in brackets", code: `<div className={clsx({ ["h-0"]: collapsed })}>{children}</div>`, errors: reported() },
    { name: "string concatenation", code: `<div className={"overflow-hidden " + (c ? "h-0" : "")}>{children}</div>`, errors: reported() },
    { name: "a collapse class on both sides of nested ternaries", code: `<div className={c ? "h-0" : d ? "h-0" : ""}>{children}</div>`, errors: reported() },
    { name: "collapse inside another ternary", code: `<div className={a ? "flex" : b ? "h-0" : "block"}>{children}</div>`, errors: reported() },
    { name: "collapse after &&", code: `<div className={cn(a && (b ? "h-0" : ""))}>{children}</div>`, errors: reported() },
    { name: "an element inside", code: `<div className={c ? "h-0" : ""}><button>Approve</button></div>`, errors: reported() },
    { name: "a name inside, which can be a local named undefined", code: `<div className={c ? "h-0" : ""}>{undefined}</div>`, errors: reported() },
    { name: "a number inside is content", code: `<div className={c ? "h-0" : ""}>{0}</div>`, errors: reported() },
    { name: "inert React drops", code: `<div className={c ? "h-0" : ""} inert={false}>{children}</div>`, errors: reported() },
    { name: "aria-hidden leaves it focusable", code: `<div className={c ? "h-0" : ""} aria-hidden={c}>{children}</div>`, errors: reported() },
    { name: "other collapse classes", code: `<div className={c ? "collapsed" : ""}>{children}</div>`, options: [{ collapseClasses: ["collapsed"] }], errors: reported() },
  ],
});
