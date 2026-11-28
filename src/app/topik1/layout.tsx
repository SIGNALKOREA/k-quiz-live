import AccessGuard from "@/components/AccessGuard";

export default function Topik1Layout({ children }: { children: React.ReactNode }) {
  return (
    <AccessGuard requiredScope="topik1" allowPreview>
      {children}
    </AccessGuard>
  );
}