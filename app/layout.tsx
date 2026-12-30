import Workspace from "./Workspace";
import "./style.css";
export const metadata = { title: "AgentTimeMachine • Recovery workspace" };
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Workspace />
        {children}
      </body>
    </html>
  );
}
