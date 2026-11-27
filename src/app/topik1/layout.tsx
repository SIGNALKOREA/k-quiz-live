import AccessGuard from "@/components/AccessGuard";

export const instant = false;

export default function Topik1Layout({ children }: { children: React.ReactNode }) {
  return <AccessGuard requiredScope="topik1">{children}</AccessGuard>;
}