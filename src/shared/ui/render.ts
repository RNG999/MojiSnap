import type { ReactNode } from "react";

export function when(condition: boolean, render: () => ReactNode): ReactNode {
  return condition ? render() : undefined;
}
