/**
 * Keeps the app on screen, and its text correct, when something outside it rewrites the page.
 *
 * Built-in page translation (and some extensions) replace text nodes with <font> wrappers. React
 * still holds the original node, so its next removeChild / insertBefore on it throws NotFoundError,
 * and with no boundary the whole app unmounts (white screen).
 *
 * The guard remembers which element took the place of each replaced text node, then:
 *  - removeChild of a replaced node removes its replacement, so no stale text is left behind;
 *  - insertBefore relative to a replaced node inserts before its replacement, keeping the order;
 *  - a text update on a replaced node puts the original node back, so the new value is shown.
 * Calls on untouched nodes pass through unchanged.
 */
type GuardedNode = Node & { __soloDomGuard?: boolean };

/** Original text node → the element that replaced it on the page. */
const replacements = new WeakMap<Node, Node>();
let observer: MutationObserver | null = null;

function remember(records: MutationRecord[]): void {
  for (const record of records) {
    if (record.removedNodes.length === 0) continue;
    for (const removed of Array.from(record.removedNodes)) {
      if (removed.nodeType !== Node.TEXT_NODE) continue;
      const added = Array.from(record.addedNodes).find((n) => n.nodeType === Node.ELEMENT_NODE);
      const neighbour = [record.previousSibling, record.nextSibling].find((n) => n?.nodeName === "FONT");
      const replacement = added ?? neighbour;
      if (replacement) replacements.set(removed, replacement);
    }
  }
}

/** The stand-in for `node` that sits directly under `parent`, if any. */
function standIn(parent: Node, node: Node): Node | null {
  // The node was moved inside wrappers that sit where it used to be.
  for (let current = node.parentNode; current && current.nodeName === "FONT"; current = current.parentNode) {
    if (current.parentNode === parent) return current;
  }
  // The node was detached and an element was put in its place.
  if (observer) remember(observer.takeRecords());
  const replacement = replacements.get(node);
  return replacement && replacement.parentNode === parent ? replacement : null;
}

export function installDomGuard(proto: Node = Node.prototype): void {
  const guarded = proto as GuardedNode;
  if (guarded.__soloDomGuard) return;
  guarded.__soloDomGuard = true;

  if (typeof MutationObserver !== "undefined" && typeof document !== "undefined") {
    observer = new MutationObserver(remember);
    observer.observe(document, { childList: true, subtree: true });
  }

  const removeChild = proto.removeChild;
  proto.removeChild = function <T extends Node>(this: Node, child: T): T {
    if (child && child.parentNode !== this) {
      const replacement = standIn(this, child);
      if (replacement) removeChild.call(this, replacement);
      replacements.delete(child);
      return child;
    }
    return removeChild.call(this, child) as T;
  };

  const insertBefore = proto.insertBefore;
  proto.insertBefore = function <T extends Node>(this: Node, node: T, reference: Node | null): T {
    if (reference && reference.parentNode !== this) {
      return insertBefore.call(this, node, standIn(this, reference)) as T;
    }
    return insertBefore.call(this, node, reference) as T;
  };

  // React updates text through nodeValue; on a replaced (detached) node that would change nothing on screen.
  const nodeValue = Object.getOwnPropertyDescriptor(proto, "nodeValue");
  if (nodeValue?.set && nodeValue.get) {
    const set = nodeValue.set;
    Object.defineProperty(proto, "nodeValue", {
      ...nodeValue,
      set(this: Node, value: string | null) {
        set.call(this, value);
        if (this.nodeType !== Node.TEXT_NODE || this.parentNode) return;
        if (observer) remember(observer.takeRecords());
        const replacement = replacements.get(this);
        const parent = replacement?.parentNode;
        if (!replacement || !parent) return;
        replacements.delete(this);
        insertBefore.call(parent, this, replacement);
        removeChild.call(parent, replacement);
      },
    });
  }
}
