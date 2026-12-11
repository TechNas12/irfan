import { ReactNode } from "react";

export default function MovieGrid({ children }: { children: ReactNode }) {
  return <div className="films">{children}</div>;
}
