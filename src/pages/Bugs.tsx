import { useConfirmAction } from '@/hooks/use-confirm-action';
import { useState, useEffect } from 'react';
import { PageHeader } from '@/components/Layout/PageHeader';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';
import { Bug, MessageSquare, Clock, Send, Trash2, Archive } from 'lucide-react';

interface BugReport {
  id: string;
  title: string;
  description: string;
  status: string;
  created_at: string;
  user_id: string;
  profiles: {
    username: string;
  };
  bug_departments: {
    departments: {
      name: string;
    };
  }[];
}

interface Department {
  id: string;
  name: string;
}

interface Comment {
  id: string;
  content: string;
  created_at: string;
  user_id: string;
  profiles: { username: string };
}

export default function Bugs() {
  const { confirmAction, confirmation } = useConfirmAction();
  const { user, hasRole } = useAuth();
  const [bugs, setBugs] = useState<BugReport[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [selectedDepartments, setSelectedDepartments] = useState<string[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  // Dialog state
  const [selectedBug, setSelectedBug] = useState<BugReport | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [comments, setComments] = useState<Comment[]>([]);
  const [newComment, setNewComment] = useState('');

  const canViewAll = hasRole('admin') || hasRole('karbantartas');
  const canEditStatus = hasRole('admin') || hasRole('karbantartas');

  useEffect(() => {
    fetchDepartments();
    fetchBugs();
  }, [user]);

  const fetchDepartments = async () => {
    const { data } = await supabase.from('departments').select('*').order('name');
    if (data) setDepartments(data);
  };

  const fetchBugs = async () => {
    if (!user) return;

    let query = supabase
      .from('bugs')
      .select(`
        *,
        profiles(username),
        bug_departments(departments(name))
      `)
      .order('created_at', { ascending: false });

    if (!canViewAll) {
      query = query.eq('user_id', user.id);
    }

    const { data, error } = await query;
    if (error) { toast.error(error.message); return; }
    if (data) setBugs(data);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    if(import.meta.env.MODE==='demo'){
      const {error}=await supabase.rpc('submit_bug' as any,{_title:title,_description:description,_departments:selectedDepartments} as any);
      if(error){toast.error(error.message);return;}
    } else {
    const { data: bug, error } = await supabase
      .from('bugs')
      .insert({
        title,
        description,
        user_id: user.id,
      })
      .select()
      .single();

    if (error) {
      toast.error('Hiba a bejelentés létrehozásakor');
      return;
    }

    if (bug && selectedDepartments.length > 0) {
      const deptInserts = selectedDepartments.map((deptId) => ({
        bug_id: bug.id,
        department_id: deptId,
      }));

      const { error: deptError } = await supabase.from('bug_departments').insert(deptInserts);
      if(deptError){toast.error('A hibabejelentés mentve, de az osztály-hozzárendelés sikertelen: '+deptError.message);return;}
    }

    }
    setTitle('');
    setDescription('');
    setSelectedDepartments([]);
    toast.success('Hibabejelentés sikeresen elküldve!');
    fetchBugs();
  };

  const updateStatus = async (id: string, newStatus: string) => {
    const { error } = await supabase
      .from('bugs')
      .update({ status: newStatus as any })
      .eq('id', id).select('id').single();

    if (error) {
      toast.error('Hiba a státusz frissítésekor');
    } else {
      toast.success('Státusz frissítve!');
      fetchBugs();
      if (selectedBug?.id === id) {
        setSelectedBug({ ...selectedBug, status: newStatus });
      }
    }
  };

  const archiveBug = async (id: string) => {
    if (!await confirmAction('Biztosan archiválni szeretnéd ezt a hibabejelentést?')) return;

    const { error } = await supabase
      .from('bugs')
      .update({ status: 'archivalva' as const })
      .eq('id', id).select('id').single();

    if (error) {
      toast.error('Hiba az archiválás során: ' + error.message);
    } else {
      toast.success('Hibabejelentés archiválva! Az Archiválva szűrőben megtalálható.');
      fetchBugs();
      setDialogOpen(false);
      setSelectedBug(null);
    }
  };

  const deleteBug = async (id: string) => {
    if (!await confirmAction('Biztosan törölni szeretnéd ezt a hibabejelentést?')) return;

    const { error } = await supabase.from('bugs').delete().eq('id', id).select('id').single();

    if (error) {
      toast.error('Hiba a törlés során: ' + error.message);
    } else {
      toast.success('Hibabejelentés törölve!');
      fetchBugs();
      setDialogOpen(false);
      setSelectedBug(null);
    }
  };

  const fetchComments = async (bugId: string) => {
    const { data } = await supabase
      .from('comments')
      .select('*, profiles(username)')
      .eq('bug_id', bugId)
      .order('created_at', { ascending: true });

    if (data) setComments(data);
  };

  const addComment = async () => {
    if (!selectedBug || !user || !newComment.trim()) return;

    const { error } = await supabase.from('comments').insert({
      bug_id: selectedBug.id,
      user_id: user.id,
      content: newComment,
    });

    if (error) {
      toast.error('Hiba a komment hozzáadásakor');
    } else {
      setNewComment('');
      fetchComments(selectedBug.id);
      toast.success('Komment hozzáadva!');
    }
  };

  const openBugDialog = (bug: BugReport) => {
    setSelectedBug(bug);
    setDialogOpen(true);
    fetchComments(bug.id);
  };

  const filteredBugs = bugs.filter((bug) => {
    const matchesSearch =
      bug.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      bug.description.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus = (statusFilter === 'all' ? bug.status !== 'archivalva' : bug.status === statusFilter);
    return matchesSearch && matchesStatus;
  });

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'kesz': return 'bg-green-500/10 text-green-500';
      case 'folyamatban': return 'bg-blue-500/10 text-blue-500';
      case 'bekuldve': return 'bg-yellow-500/10 text-yellow-500';
      case 'elutasitva': return 'bg-red-500/10 text-red-500';
      case 'fuggo': return 'bg-orange-500/10 text-orange-500';
      case 'archivalva': return 'bg-gray-500/10 text-gray-500';
      default: return 'bg-muted text-muted-foreground';
    }
  };

  const getStatusLabel = (status: string) => {
    switch (status) {
      case 'kesz': return 'Kész';
      case 'folyamatban': return 'Folyamatban';
      case 'bekuldve': return 'Beküldve';
      case 'elutasitva': return 'Elutasítva';
      case 'fuggo': return 'Függő';
      case 'archivalva': return 'Archiválva';
      default: return status;
    }
  };

  return (
    <div>
      {confirmation}
      <PageHeader
        title="Hibabejelentés"
        subtitle="Jelentsd be a felmerülő problémákat"
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 lg:gap-6">
        {/* Submit Form - First on mobile */}
        <div className="lg:col-span-1 order-first lg:order-last">
          <Card className="p-4 lg:p-6 bg-card/50 backdrop-blur border-border lg:sticky lg:top-6">
            <h3 className="text-lg lg:text-xl font-semibold mb-4 lg:mb-6">Új hibabejelentés</h3>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="title">Cím *</Label>
                <Input
                  id="title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="description">Leírás *</Label>
                <Textarea
                  id="description"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={4}
                  required
                />
              </div>

              <div className="space-y-2">
                <Label>Érintett osztályok</Label>
                <div className="space-y-2 max-h-32 overflow-y-auto">
                  {departments.map((dept) => (
                    <div key={dept.id} className="flex items-center space-x-2">
                      <Checkbox
                        id={`dept-${dept.id}`}
                        checked={selectedDepartments.includes(dept.id)}
                        onCheckedChange={(checked) => {
                          if (checked) {
                            setSelectedDepartments([...selectedDepartments, dept.id]);
                          } else {
                            setSelectedDepartments(selectedDepartments.filter((id) => id !== dept.id));
                          }
                        }}
                      />
                      <Label htmlFor={`dept-${dept.id}`} className="text-sm font-normal cursor-pointer">
                        {dept.name}
                      </Label>
                    </div>
                  ))}
                </div>
              </div>

              <Button type="submit" className="w-full">
                Beküldés
              </Button>
            </form>
          </Card>
        </div>

        {/* Bugs List */}
        <div className="lg:col-span-2">
          <Card className="p-4 lg:p-6 bg-card/50 backdrop-blur border-border">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-4 lg:mb-6">
              <h3 className="text-lg lg:text-xl font-semibold flex items-center gap-2">
                <Bug className="h-5 w-5" />
                Hibabejelentések
              </h3>
              <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
                <Input
                  placeholder="Keresés..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full sm:w-48"
                />
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger className="w-full sm:w-40">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Aktív elemek</SelectItem>
                    <SelectItem value="archivalva">Archiválva</SelectItem>
                    <SelectItem value="bekuldve">Beküldve</SelectItem>
                    <SelectItem value="fuggo">Függő</SelectItem>
                    <SelectItem value="folyamatban">Folyamatban</SelectItem>
                    <SelectItem value="kesz">Kész</SelectItem>
                    <SelectItem value="elutasitva">Elutasítva</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-3 lg:space-y-4">
              {filteredBugs.length === 0 ? (
                <p className="text-center text-muted-foreground py-8">Nincsenek hibák</p>
              ) : (
                filteredBugs.map((bug) => (
                  <Card
                    key={bug.id}
                    className="p-3 lg:p-4 hover:bg-primary/5 transition-colors cursor-pointer"
                    onClick={() => openBugDialog(bug)}
                  >
                    <div className="flex justify-between items-start">
                      <div className="flex-1 min-w-0">
                        <h4 className="font-semibold mb-2 truncate">{bug.title}</h4>
                        <p className="text-xs lg:text-sm text-muted-foreground mb-2 line-clamp-2">
                          {bug.description}
                        </p>
                        <div className="flex items-center gap-2 text-xs text-muted-foreground">
                          <Clock className="h-3 w-3 flex-shrink-0" />
                          <span className="truncate">
                            {new Date(bug.created_at).toLocaleDateString('hu-HU')}
                            <span className="mx-1">•</span>
                            {bug.profiles?.username ?? 'Törölt felhasználó'}
                          </span>
                        </div>
                      </div>
                      <Badge className={`${getStatusColor(bug.status || 'bekuldve')} flex-shrink-0 ml-2`}>
                        {getStatusLabel(bug.status || 'bekuldve')}
                      </Badge>
                    </div>
                  </Card>
                ))
              )}
            </div>
          </Card>
        </div>
      </div>

      {/* Bug Detail Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center justify-between pr-8">
              <span className="truncate">{selectedBug?.title}</span>
              {selectedBug && (
                <Badge className={getStatusColor(selectedBug.status || 'bekuldve')}>
                  {getStatusLabel(selectedBug.status || 'bekuldve')}
                </Badge>
              )}
            </DialogTitle>
          </DialogHeader>
          
          {selectedBug && (
            <div className="space-y-4 lg:space-y-6">
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Clock className="h-4 w-4" />
                {selectedBug.profiles?.username ?? 'Törölt felhasználó'}
                {' • '}
                {new Date(selectedBug.created_at).toLocaleDateString('hu-HU')}
              </div>

              <div className="flex gap-2 flex-wrap">
                {selectedBug.bug_departments.map((dept, idx) => (
                  <Badge key={idx} variant="outline">
                    {dept.departments?.name ?? 'Törölt osztály'}
                  </Badge>
                ))}
              </div>

              <p className="text-muted-foreground">{selectedBug.description}</p>

              <div className="flex gap-2 items-center flex-wrap">
                {canEditStatus && (
                  <>
                    {selectedBug.status === 'archivalva' ? <Label>Visszaállítás státusza:</Label> : <Label>Státusz:</Label>}
                    <Select 
                      value={selectedBug.status || 'bekuldve'} 
                      onValueChange={(val) => updateStatus(selectedBug.id, val)}
                    >
                      <SelectTrigger className="w-40 lg:w-48">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="archivalva" disabled>Archiválva</SelectItem>
                        <SelectItem value="bekuldve">Beküldve</SelectItem>
                        <SelectItem value="fuggo">Függő</SelectItem>
                        <SelectItem value="folyamatban">Folyamatban</SelectItem>
                        <SelectItem value="kesz">Kész</SelectItem>
                        <SelectItem value="elutasitva">Elutasítva</SelectItem>
                      </SelectContent>
                    </Select>
                    {selectedBug.status !== 'archivalva' && <Button variant="outline" onClick={() => archiveBug(selectedBug.id)}>
                      <Archive className="h-4 w-4 mr-2" /> Archiválás
                    </Button>}
                  </>
                )}
                
                {selectedBug.user_id === user?.id && (
                  <Button variant="destructive" onClick={() => deleteBug(selectedBug.id)}>
                    <Trash2 className="h-4 w-4 mr-2" /> Törlés
                  </Button>
                )}
              </div>

              <div className="border-t border-border pt-4">
                <h4 className="font-semibold flex items-center gap-2 mb-4">
                  <MessageSquare className="h-4 w-4" />
                  Kommentek ({comments.length})
                </h4>

                <div className="space-y-3 max-h-[300px] overflow-y-auto mb-4">
                  {comments.length === 0 ? (
                    <p className="text-sm text-muted-foreground text-center py-4">
                      Még nincsenek kommentek
                    </p>
                  ) : (
                    comments.map((comment) => (
                      <Card key={comment.id} className="p-3">
                        <div className="flex justify-between items-start mb-2">
                          <span className="font-semibold text-sm">{comment.profiles?.username ?? 'Törölt felhasználó'}</span>
                          <span className="text-xs text-muted-foreground">
                            {new Date(comment.created_at).toLocaleDateString('hu-HU')}
                          </span>
                        </div>
                        <p className="text-sm">{comment.content}</p>
                      </Card>
                    ))
                  )}
                </div>

                <div className="flex gap-2">
                  <Textarea
                    placeholder="Új komment..."
                    value={newComment}
                    onChange={(e) => setNewComment(e.target.value)}
                    className="flex-1 min-h-[80px]"
                  />
                </div>
                <Button onClick={addComment} className="w-full mt-2">
                  <Send className="h-4 w-4 mr-2" /> Küldés
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}