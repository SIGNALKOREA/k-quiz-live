import AccessGuard from "@/components/AccessGuard";

export const instant = false;

export default function KahootLayout({ children }: { children: React.ReactNode }) {
  return <AccessGuard requiredScope="kahoot">{children}</AccessGuard>;
}