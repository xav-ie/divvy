import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ICON_NAMES } from "../../src/components/iconNames.ts";
import { ICONS, Icon } from "../../src/components/icons.tsx";

const astro = Object.values(
  import.meta.glob<string>("../../src/components/Icon.astro", {
    query: "?raw",
    import: "default",
    eager: true,
  }),
)[0]!;

/** Icon.astro's map, name to the Lucide component it imports. */
const astroMap = (): Record<string, string> => {
  const body = astro.slice(astro.indexOf("const ICONS = {"));
  const block = body.slice(0, body.indexOf("}"));
  return Object.fromEntries(
    [...block.matchAll(/^\s+(\w+): (\w+),$/gm)].map((m) => [m[1]!, m[2]!]),
  );
};

describe("icons", () => {
  it("gives every name an icon, the same one on pages and in islands", () => {
    const pages = astroMap();
    expect(Object.keys(ICONS).sort()).toEqual([...ICON_NAMES].sort());
    expect(Object.keys(pages).sort()).toEqual([...ICON_NAMES].sort());
    for (const name of ICON_NAMES)
      expect([name, pages[name]]).toEqual([name, ICONS[name].displayName]);
  });

  it("draws a decorative 2px line icon", () => {
    const html = renderToStaticMarkup(createElement(Icon, { name: "edit" }));
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain('stroke-width="2"');
    expect(html).toContain('width="20"');
    expect(html).toContain("lucide-pencil");
  });
});
