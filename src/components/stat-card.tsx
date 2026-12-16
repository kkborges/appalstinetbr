import type { ReactNode } from "react";
import { TrendingUp, TrendingDown } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

/** Variação vs. mês anterior; sem base de comparação mostra um aviso neutro (nunca inventa %). */
export function Growth({ value }: { value: number | null }) {
  if (value === null) return <span className="text-xs text-muted-foreground">sem mês anterior para comparar</span>;
  const up = value >= 0;
  return (
    <span className="flex items-center gap-1 text-xs">
      <span className={`flex items-center gap-1 ${up ? "text-green-600" : "text-red-600"}`}>
        {up ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
        {up ? "+" : ""}
        {value.toLocaleString("pt-BR")}%
      </span>
      <span className="text-muted-foreground">vs mês anterior</span>
    </span>
  );
}

export function StatCard({ title, value, icon, children }: { title: string; value: ReactNode; icon: ReactNode; children?: ReactNode }) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-sm font-medium">{title}</CardTitle>
        {icon}
      </CardHeader>
      <CardContent>
        <div className="text-2xl font-bold">{value}</div>
        <div className="mt-1 space-y-1">{children}</div>
      </CardContent>
    </Card>
  );
}
