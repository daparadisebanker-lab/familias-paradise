"use client";

import { useState } from "react";

/**
 * One framed view of the side-by-side demo. The source is kept from the first render: the
 * page re-renders after each control (a fresh signed link each time), and the pane must
 * not reload; it follows the demo by itself (its own live layer and demo bar).
 */
export function Pane({
  src,
  title,
  className,
}: {
  src: string;
  title: string;
  className?: string;
}) {
  const [first] = useState(src);
  return <iframe src={first} title={title} className={className} data-pane={title} />;
}
