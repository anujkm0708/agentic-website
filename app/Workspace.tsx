"use client";
import { usePathname } from "next/navigation";
import { History } from "lucide-react";
export default function Workspace() {
  const path = usePathname();
  return (
    <nav className="workspaceNav" aria-label="Workspace">
      <a className="brand" href="/">
        <History size={21} />
        AgentTimeMachine
      </a>
      {Object.entries({
        "/": "Planner",
        "/operations": "Operations",
        "/network": "Agent network",
        "/studio": "Studio",
      }).map(([href, title]) => (
        <a
          key={href}
          href={href}
          aria-current={path === href ? "page" : undefined}
        >
          {title}
        </a>
      ))}
    </nav>
  );
}
