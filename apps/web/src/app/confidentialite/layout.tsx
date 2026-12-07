import { CadrePagePublique } from "@/speedfood/cadre-public";

export default function ConfidentialiteLayout({ children }: { children: React.ReactNode }) {
  return <CadrePagePublique focus>{children}</CadrePagePublique>;
}
