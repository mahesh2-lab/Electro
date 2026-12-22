import { redirect } from "next/navigation";
import { AppShell } from "../../../components/AppShell";
import { SmallScreenWarning } from "../../../components/SmallScreenWarning";
import { getCurrentSession } from "../../../utils/auth";

export default async function WorkspaceLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const session = await getCurrentSession();
  if (!session) redirect("/login");

  return <><AppShell>{children}</AppShell><SmallScreenWarning /></>;
}
