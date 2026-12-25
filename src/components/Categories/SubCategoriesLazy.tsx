"use client";

import { useEffect, useState, type ComponentProps, type ComponentType } from "react";
import type SubCategories from "./SubCategories";

// The sub-category row under the menus (vertical panel, themed chips), with its slider loaded only when a category
// with sub-categories is on screen: most visits never show it, and the slider was ~100 KB of JavaScript on every page.
// The server has it ready beforehand, so a direct link still has the row in its HTML.
// Not React.lazy + Suspense: React sends a finished boundary this big as a hidden block that a script moves into
// place, so the row would be missing without JavaScript.
type Props = ComponentProps<typeof SubCategories>;
type Row = ComponentType<Props>;

const load = async (): Promise<Row> => (await import("./SubCategories")).default;
let loaded: Row | null = import.meta.env.SSR ? await load() : null;

export default function SubCategoriesLazy(props: Props) {
  const [Row, setRow] = useState<Row | null>(() => loaded);

  useEffect(() => {
    if (Row) return;
    let gone = false;
    load()
      .then((row) => {
        loaded = row;
        if (!gone) setRow(() => row);
      })
      .catch(() => {}); // offline: the server's row stays, the categories above still work
    return () => {
      gone = true;
    };
  }, [Row]);

  // Until the slider is here, whatever the server drew stays untouched
  if (!Row) return <div key="server" className="contents" suppressHydrationWarning dangerouslySetInnerHTML={{ __html: "" }} />;
  return (
    <div key="row" className="contents">
      <Row {...props} />
    </div>
  );
}
