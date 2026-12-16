import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { WorkspaceShell } from "../../../components/WorkspaceShell";
import { auth } from "../../../utils/auth";

export default async function WorkspaceLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");

  return <WorkspaceShell>{children}</WorkspaceShell>;
}
