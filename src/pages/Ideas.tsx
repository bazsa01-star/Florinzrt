import { useConfirmAction } from '@/hooks/use-confirm-action';
import { useState, useEffect } from 'react';
import { PageHeader } from '@/components/Layout/PageHeader';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { MessageSquare, Send, Clock, Trash2, Archive, Info } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

interface Comment {
  id: string;
  content: string;
  created_at: string;
  user_id: string;
  profiles: { username: string };
}

interface Idea {
  id: string;
  title: string;
  description: string;
  user_id: string | null;
  is_anonymous: boolean;
  is_own?: boolean;
  status: string;
  created_at: string;
  profiles: { username: string; full_name: string | null } | null;
  idea_departments: { departments: { name: string }; department_id: string }[];
}

export default function Ideas() {
  const { confirmAction, confirmation } = useConfirmAction();
  const { user, hasRole } = useAuth();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [anonymous, setAnonymous] = useState(false);
  const [selectedDepts, setSelectedDepts] = useState<string[]>([]);
  const [ideas, setIdeas] = useState<Idea[]>([]);
  const [departments, setDepartments] = useState<{ id: string; name: string }[]>([]);
  const [userDepartments, setUserDepartments] = useState<string[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  
  // Dialog state
  const [selectedIdea, setSelectedIdea] = useState<Idea | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [comments, setComments] = useState<Comment[]>([]);
  const [newComment, setNewComment] = useState('');

  useEffect(() => {
    fetchDepartments();
    fetchUserDepartments();
    fetchIdeas();
  }, [user]);

  const fetchDepartments = async () => {
    const { data } = await supabase.from('departments').select('id, name').order('name');
    if (data) setDepartments(data);
  };

  const fetchUserDepartments = async () => {
    if (!user) return;
    const { data } = await supabase
      .from('user_departments')
      .select('department_id')
      .eq('user_id', user.id);
    if (data) setUserDepartments(data.map(d => d.department_id));
  };

  const fetchIdeas = async () => {
    if (!user) return;

    let query = supabase
      .from('ideas')
      .select(`
        *,
        profiles:user_id(username, full_name),
        idea_departments(departments(name), department_id)
      `)
      .order('created_at', { ascending: false });

    const { data, error } = await query;
    if (error) { toast.error(error.message); return; }
    
    if (data) {
      // Filter based on role
      if (hasRole('admin') || hasRole('igazgato')) {
        // Admins see all
        setIdeas(data);
      } else if (hasRole('osztalyvezeto')) {
        // Osztályvezető sees their department ideas
        const { data: userDepts } = await supabase
          .from('user_departments')
          .select('department_id')
          .eq('user_id', user.id);
        
        const deptIds = userDepts?.map(d => d.department_id) || [];
        
        const filtered = data.filter(idea => {
          // Show own ideas
          if (idea.user_id === user.id || idea.is_own) return true;
          // Show ideas from their departments
          return idea.idea_departments.some(id => deptIds.includes(id.department_id));
        });
        setIdeas(filtered);
      } else {
        // Regular users see only their own
        const filtered = data.filter(idea => idea.user_id === user.id || idea.is_own);
        setIdeas(filtered);
      }
    }
  };

  const fetchComments = async (ideaId: string) => {
    const { data } = await supabase
      .from('comments')
      .select('*, profiles(username)')
      .eq('idea_id', ideaId)
      .order('created_at', { ascending: true });

    if (data) setComments(data);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    const { error } = await supabase.rpc('submit_idea', {
      _title: title,
      _description: description,
      _anonymous: anonymous,
      _departments: selectedDepts,
    });

    if (error) {
      toast.error('Hiba az ötlet beküldésekor: ' + error.message);
      return;
    }

    setTitle('');
    setDescription('');
    setAnonymous(false);
    setSelectedDepts([]);
    toast.success('Ötlet sikeresen beküldve!');
    fetchIdeas();
  };

  const changeStatus = async (id: string, status: string) => {
    const { error } = await supabase
      .from('ideas')
      .update({ status: status as any })
      .eq('id', id).select('id').single();

    if (error) {
      toast.error('Hiba a státusz frissítésekor: ' + error.message);
    } else {
      toast.success('Státusz frissítve!');
      fetchIdeas();
      if (selectedIdea?.id === id) {
        setSelectedIdea({ ...selectedIdea, status });
      }
    }
  };

  const archiveIdea = async (id: string) => {
    if (!await confirmAction('Biztosan archiválni szeretnéd ezt az ötletet?')) return;

    const { error } = await supabase
      .from('ideas')
      .update({ status: 'archivalva' as any })
      .eq('id', id).select('id').single();

    if (error) {
      toast.error('Hiba az archiválás során: ' + error.message);
    } else {
      toast.success('Ötlet archiválva! Az Archiválva szűrőben megtalálható.');
      fetchIdeas();
      setDialogOpen(false);
      setSelectedIdea(null);
    }
  };

  const addComment = async () => {
    if (!selectedIdea || !user || !newComment.trim()) return;

    const { error } = await supabase.from('comments').insert({
      idea_id: selectedIdea.id,
      user_id: user.id,
      content: newComment,
    });

    if (error) {
      toast.error('Hiba a komment hozzáadásakor');
    } else {
      setNewComment('');
      fetchComments(selectedIdea.id);
      toast.success('Komment hozzáadva!');
    }
  };

  const deleteIdea = async (id: string) => {
    if (!await confirmAction('Biztosan törölni szeretnéd ezt az ötletet?')) return;

    const { error } = await supabase.from('ideas').delete().eq('id', id).select('id').single();

    if (error) {
      toast.error('Hiba a törlés során: ' + error.message);
    } else {
      toast.success('Ötlet törölve!');
      fetchIdeas();
      setDialogOpen(false);
      setSelectedIdea(null);
    }
  };

  const openIdeaDialog = (idea: Idea) => {
    setSelectedIdea(idea);
    setDialogOpen(true);
    fetchComments(idea.id);
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'megvalositva': return 'bg-green-500/10 text-green-500 border-green-500/20';
      case 'folyamatban': return 'bg-blue-500/10 text-blue-500 border-blue-500/20';
      case 'bekuldve': return 'bg-yellow-500/10 text-yellow-500 border-yellow-500/20';
      case 'elutasitva': return 'bg-red-500/10 text-red-500 border-red-500/20';
      case 'fuggo': return 'bg-orange-500/10 text-orange-500 border-orange-500/20';
      case 'archivalva': return 'bg-gray-500/10 text-gray-500 border-gray-500/20';
      default: return 'bg-muted text-muted-foreground';
    }
  };

  const getStatusLabel = (status: string) => {
    switch (status) {
      case 'megvalositva': return 'Megvalósítva';
      case 'folyamatban': return 'Folyamatban';
      case 'bekuldve': return 'Beküldve';
      case 'elutasitva': return 'Elutasítva';
      case 'fuggo': return 'Függő';
      case 'archivalva': return 'Archiválva';
      default: return status;
    }
  };

  const filteredIdeas = ideas.filter((idea) => {
    const matchesSearch =
      idea.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      idea.description.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus = (statusFilter === 'all' ? idea.status !== 'archivalva' : idea.status === statusFilter);
    return matchesSearch && matchesStatus;
  });

  return (
    <div>
      {confirmation}
      <PageHeader
        title="Ötletláda"
        subtitle="Küldj be ötleteket a vállalat fejlesztéséhez"
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 lg:gap-6">
        {/* Submit Form - First on mobile */}
        <div className="lg:col-span-1 order-first lg:order-last">
          <Card className="p-4 lg:p-6 bg-card/50 backdrop-blur border-border lg:sticky lg:top-6">
            <h3 className="text-lg lg:text-xl font-semibold mb-4 lg:mb-6">Új ötlet beküldése</h3>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="title">Cím</Label>
                <Input
                  id="title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Rövid cím..."
                  required
                  className="bg-secondary border-border"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="description">Ötlet leírása</Label>
                <Textarea
                  id="description"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Írd le az ötletedet részletesen..."
                  required
                  className="min-h-24 bg-secondary border-border"
                />
              </div>

              <div className="space-y-2">
                <Label>Osztályok</Label>
                <div className="grid grid-cols-2 gap-2 max-h-32 overflow-y-auto">
                  {departments.map(dept => (
                    <div key={dept.id} className="flex items-center space-x-2">
                      <Checkbox
                        id={dept.id}
                        checked={selectedDepts.includes(dept.id)}
                        onCheckedChange={(checked) => {
                          if (checked) {
                            setSelectedDepts([...selectedDepts, dept.id]);
                          } else {
                            setSelectedDepts(selectedDepts.filter(d => d !== dept.id));
                          }
                        }}
                      />
                      <Label htmlFor={dept.id} className="font-normal cursor-pointer text-sm">
                        {dept.name}
                      </Label>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex items-center space-x-2">
                <Checkbox
                  id="anonymous"
                  checked={anonymous}
                  onCheckedChange={(checked) => setAnonymous(checked as boolean)}
                />
                <Label htmlFor="anonymous" className="font-normal cursor-pointer">
                  Anonim beküldés
                </Label>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="ghost" size="icon" className="h-6 w-6">
                      <Info className="h-4 w-4 text-muted-foreground" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent side="top" className="w-64 text-sm">
                    Anonim beküldés esetén nem szerkesztheted és nem látod a saját ötleted.
                  </PopoverContent>
                </Popover>
              </div>

              <Button type="submit" className="w-full">Ötlet beküldése</Button>
            </form>
          </Card>
        </div>

        {/* Ideas List */}
        <div className="lg:col-span-2 space-y-4 lg:space-y-6">
          <Card className="p-4 lg:p-6 bg-card/50 backdrop-blur border-border">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-4 lg:mb-6">
              <h3 className="text-lg lg:text-xl font-semibold">Beküldött ötletek</h3>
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
                    <SelectItem value="megvalositva">Megvalósítva</SelectItem>
                    <SelectItem value="elutasitva">Elutasítva</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            
            <div className="space-y-3 lg:space-y-4">
              {filteredIdeas.length === 0 ? (
                <p className="text-center text-muted-foreground py-8">Nincsenek ötletek</p>
              ) : (
                filteredIdeas.map(idea => (
                  <Card 
                    key={idea.id} 
                    className="p-3 lg:p-4 cursor-pointer transition-all hover:bg-primary/5"
                    onClick={() => openIdeaDialog(idea)}
                  >
                    <div className="flex items-start justify-between mb-2">
                      <div className="flex-1 min-w-0">
                        <h4 className="font-semibold truncate">{idea.title}</h4>
                        <p className="text-xs lg:text-sm text-muted-foreground mt-1 flex items-center gap-2">
                          <Clock className="h-3 w-3 flex-shrink-0" />
                          <span className="truncate">
                            {idea.is_anonymous ? 'Anonim' : idea.profiles?.username || 'Ismeretlen'}
                            {' • '}
                            {new Date(idea.created_at).toLocaleDateString('hu-HU')}
                          </span>
                        </p>
                        <div className="flex gap-1 mt-2 flex-wrap">
                          {idea.idea_departments.map((dept, idx) => (
                            <Badge key={idx} variant="outline" className="text-xs">
                              {dept.departments?.name ?? 'Törölt osztály'}
                            </Badge>
                          ))}
                        </div>
                      </div>
                      <Badge className={`${getStatusColor(idea.status)} flex-shrink-0 ml-2`}>
                        {getStatusLabel(idea.status)}
                      </Badge>
                    </div>
                    <p className="text-xs lg:text-sm mt-2 line-clamp-2">{idea.description}</p>
                  </Card>
                ))
              )}
            </div>
          </Card>
        </div>
      </div>

      {/* Idea Detail Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center justify-between pr-8">
              <span className="truncate">{selectedIdea?.title}</span>
              {selectedIdea && (
                <Badge className={getStatusColor(selectedIdea.status)}>
                  {getStatusLabel(selectedIdea.status)}
                </Badge>
              )}
            </DialogTitle>
          </DialogHeader>
          
          {selectedIdea && (
            <div className="space-y-4 lg:space-y-6">
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Clock className="h-4 w-4" />
                {selectedIdea.is_anonymous ? 'Anonim' : selectedIdea.profiles?.username}
                {' • '}
                {new Date(selectedIdea.created_at).toLocaleDateString('hu-HU')}
              </div>

              <div className="flex gap-2 flex-wrap">
                {selectedIdea.idea_departments.map((dept, idx) => (
                  <Badge key={idx} variant="outline">
                    {dept.departments?.name ?? 'Törölt osztály'}
                  </Badge>
                ))}
              </div>

              <p className="text-muted-foreground">{selectedIdea.description}</p>

              <div className="flex gap-2 items-center flex-wrap">
                {(hasRole('admin') || (hasRole('osztalyvezeto') && selectedIdea.idea_departments.some(d=>userDepartments.includes(d.department_id)))) && (
                  <>
                    {selectedIdea.status === 'archivalva' ? <Label>Visszaállítás státusza:</Label> : <Label>Státusz:</Label>}
                    <Select value={selectedIdea.status} onValueChange={(value) => changeStatus(selectedIdea.id, value)}>
                      <SelectTrigger className="w-40 lg:w-48">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="archivalva" disabled>Archiválva</SelectItem>
                        <SelectItem value="bekuldve">Beküldve</SelectItem>
                        <SelectItem value="fuggo">Függő</SelectItem>
                        <SelectItem value="folyamatban">Folyamatban</SelectItem>
                        <SelectItem value="megvalositva">Megvalósítva</SelectItem>
                        <SelectItem value="elutasitva">Elutasítva</SelectItem>
                      </SelectContent>
                    </Select>
                    {selectedIdea.status !== 'archivalva' && <Button variant="outline" onClick={() => archiveIdea(selectedIdea.id)}>
                      <Archive className="h-4 w-4 mr-2" /> Archiválás
                    </Button>}
                  </>
                )}
                {(selectedIdea.user_id === user?.id || selectedIdea.is_own) && (
                  <Button variant="destructive" onClick={() => deleteIdea(selectedIdea.id)}>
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