import AccessGuard from "@/components/AccessGuard";

export const instant = false;

export default function Topik2Layout({ children }: { children: React.ReactNode }) {
  return <AccessGuard requiredScope="topik2">{children}</AccessGuard>;
}