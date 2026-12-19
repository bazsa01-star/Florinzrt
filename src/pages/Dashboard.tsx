import { useEffect, useState } from 'react';
import { Lightbulb, Bug as BugIcon, Shirt, Clock, CheckCircle, AlertCircle, XCircle, Archive, Hourglass, ThumbsUp } from 'lucide-react';
import { PageHeader } from '@/components/Layout/PageHeader';
import { Card } from '@/components/ui/card';
import { supabase } from '@/integrations/supabase/client';

interface StatData {
  total: number;
  bekuldve: number;
  fuggo: number;
  folyamatban: number;
  kesz: number;
  megvalositva: number;
  elutasitva: number;
  archivalva: number;
}

const defaultStats: StatData = {
  total: 0,
  bekuldve: 0,
  fuggo: 0,
  folyamatban: 0,
  kesz: 0,
  megvalositva: 0,
  elutasitva: 0,
  archivalva: 0,
};

export default function Dashboard() {
  const [ideas, setIdeas] = useState<StatData>(defaultStats);
  const [bugs, setBugs] = useState<StatData>(defaultStats);
  const [clothing, setClothing] = useState<StatData>(defaultStats);

  useEffect(() => {
    const fetchStats = async () => {
      const { data: ideasData } = await supabase.from('ideas').select('status');
      if (ideasData) {
        setIdeas({
          total: ideasData.length,
          bekuldve: ideasData.filter(i => i.status === 'bekuldve').length,
          fuggo: ideasData.filter(i => i.status === 'fuggo').length,
          folyamatban: ideasData.filter(i => i.status === 'folyamatban').length,
          kesz: ideasData.filter(i => i.status === 'kesz').length,
          megvalositva: ideasData.filter(i => i.status === 'megvalositva').length,
          elutasitva: ideasData.filter(i => i.status === 'elutasitva').length,
          archivalva: ideasData.filter(i => i.status === 'archivalva').length,
        });
      }

      const { data: bugsData } = await supabase.from('bugs').select('status');
      if (bugsData) {
        setBugs({
          total: bugsData.length,
          bekuldve: bugsData.filter(b => b.status === 'bekuldve').length,
          fuggo: bugsData.filter(b => b.status === 'fuggo').length,
          folyamatban: bugsData.filter(b => b.status === 'folyamatban').length,
          kesz: bugsData.filter(b => b.status === 'kesz').length,
          megvalositva: bugsData.filter(b => b.status === 'megvalositva').length,
          elutasitva: bugsData.filter(b => b.status === 'elutasitva').length,
          archivalva: bugsData.filter(b => b.status === 'archivalva').length,
        });
      }

      const { data: clothingData } = await supabase.from('clothing_requests').select('status');
      if (clothingData) {
        setClothing({
          total: clothingData.length,
          bekuldve: clothingData.filter(c => c.status === 'bekuldve').length,
          fuggo: clothingData.filter(c => c.status === 'fuggo').length,
          folyamatban: clothingData.filter(c => c.status === 'folyamatban').length,
          kesz: clothingData.filter(c => c.status === 'kesz').length,
          megvalositva: clothingData.filter(c => c.status === 'megvalositva').length,
          elutasitva: clothingData.filter(c => c.status === 'elutasitva').length,
          archivalva: clothingData.filter(c => c.status === 'archivalva').length,
        });
      }
    };

    fetchStats();
  }, []);

  const getPercentage = (value: number, total: number) => {
    if (total === 0) return 0;
    return Math.round((value / total) * 100);
  };

  const StatCard = ({ 
    title, 
    icon: Icon, 
    data, 
    color,
    showKesz = true,
    showMegvalositva = true
  }: { 
    title: string; 
    icon: typeof Lightbulb; 
    data: StatData; 
    color: string;
    showKesz?: boolean;
    showMegvalositva?: boolean;
  }) => {
    const activeStatuses = [
      { key: 'bekuldve', label: 'Beküldve', icon: AlertCircle, color: 'text-yellow-500', value: data.bekuldve },
      { key: 'fuggo', label: 'Függő', icon: Hourglass, color: 'text-orange-500', value: data.fuggo },
      { key: 'folyamatban', label: 'Folyamatban', icon: Clock, color: 'text-blue-500', value: data.folyamatban },
      ...(showKesz ? [{ key: 'kesz', label: 'Kész', icon: CheckCircle, color: 'text-green-500', value: data.kesz }] : []),
      ...(showMegvalositva ? [{ key: 'megvalositva', label: 'Megvalósítva', icon: ThumbsUp, color: 'text-emerald-500', value: data.megvalositva }] : []),
      { key: 'elutasitva', label: 'Elutasítva', icon: XCircle, color: 'text-red-500', value: data.elutasitva },
      { key: 'archivalva', label: 'Archiválva', icon: Archive, color: 'text-gray-500', value: data.archivalva },
    ];

    return (
      <Card className="bg-card/50 backdrop-blur border border-border p-4 lg:p-6 transition-all hover:border-primary hover:shadow-lg hover:shadow-primary/10">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-base lg:text-lg font-semibold">{title}</h3>
          <Icon className={`h-6 w-6 lg:h-8 lg:w-8 ${color}`} />
        </div>
        <div className="text-3xl lg:text-4xl font-bold text-primary mb-4">{data.total}</div>
        <div className="space-y-2">
          {activeStatuses.map(status => {
            const StatusIcon = status.icon;
            const percentage = getPercentage(status.value, data.total);
            return (
              <div key={status.key} className="flex items-center gap-2">
                <StatusIcon className={`h-4 w-4 flex-shrink-0 ${status.color}`} />
                <span className="text-xs lg:text-sm text-muted-foreground flex-1">{status.label}</span>
                <span className={`text-xs lg:text-sm font-semibold ${status.color} min-w-[2rem] text-right`}>
                  {status.value}
                </span>
                <span className="text-xs text-muted-foreground min-w-[3rem] text-right">
                  ({percentage}%)
                </span>
              </div>
            );
          })}
        </div>
      </Card>
    );
  };

  return (
    <div>
      <PageHeader
        title="Kezdőlap"
        subtitle="Gyors áttekintés a rendszer állapotáról"
      />

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 lg:gap-6">
        <StatCard title="Ötletek" icon={Lightbulb} data={ideas} color="text-yellow-500" showKesz={false} />
        <StatCard title="Hibák" icon={BugIcon} data={bugs} color="text-red-500" showMegvalositva={false} />
        <StatCard title="Munkaruha igények" icon={Shirt} data={clothing} color="text-blue-500" showMegvalositva={false} />
      </div>
    </div>
  );
}