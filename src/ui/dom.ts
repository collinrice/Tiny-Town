type Child = Node | string | null | false | undefined;

/** Tiny element builder: el('button.big', { onclick }, 'Play') */
export function el<T extends HTMLElement = HTMLElement>(spec: string, props: Record<string, unknown> = {}, ...children: Child[]): T {
  const [tag, ...classes] = spec.split('.');
  const node = document.createElement(tag || 'div') as T;
  if (classes.length) node.className = classes.join(' ');
  Object.assign(node, props);
  node.append(...children.filter((c): c is Node | string => c !== null && c !== false && c !== undefined));
  return node;
}

/** Restarts a CSS animation class. */
export function replay(node: HTMLElement, name: string) {
  node.classList.remove(name);
  void node.offsetWidth;
  node.classList.add(name);
}

export const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');
export const tone = (n: number) => (n > 0 ? 'good' : n < 0 ? 'bad' : 'none');
