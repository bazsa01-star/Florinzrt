import { LucideIcon } from 'lucide-react';

interface StatCardProps {
  label: string;
  value: number;
  icon: LucideIcon;
}

export function StatCard({ label, value, icon: Icon }: StatCardProps) {
  return (
    <div className="bg-card/50 backdrop-blur border border-border rounded-xl p-6 transition-all hover:border-primary hover:shadow-lg hover:shadow-primary/10">
      <div className="flex justify-between items-center mb-4">
        <span className="text-sm text-muted-foreground">{label}</span>
        <Icon className="w-8 h-8 text-primary" />
      </div>
      <div className="text-4xl font-bold text-primary">{value}</div>
    </div>
  );
}
