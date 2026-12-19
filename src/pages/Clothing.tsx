import { useConfirmAction } from '@/hooks/use-confirm-action';
import { useState, useEffect } from 'react';
import { PageHeader } from '@/components/Layout/PageHeader';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';
import { Shirt, MessageSquare, Clock, Trash2, Archive, Download, Send } from 'lucide-react';
import * as XLSX from 'xlsx';

interface ClothingRequest {
  id: string;
  quantity: number;
  notes: string | null;
  status: string;
  created_at: string;
  user_id: string;
  profiles: {
    username: string;
  };
  clothing_types: {
    name: string;
  };
  clothing_sizes: {
    name: string;
  };
}

interface ClothingType {
  id: string;
  name: string;
}

interface ClothingSize {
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

export default function Clothing() {
  const { confirmAction, confirmation } = useConfirmAction();
  const { user, hasRole } = useAuth();
  const [requests, setRequests] = useState<ClothingRequest[]>([]);
  const [types, setTypes] = useState<ClothingType[]>([]);
  const [sizes, setSizes] = useState<ClothingSize[]>([]);
  const [selectedType, setSelectedType] = useState('');
  const [selectedSize, setSelectedSize] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [notes, setNotes] = useState('');
  const [selectedRequest, setSelectedRequest] = useState<ClothingRequest | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [newComment, setNewComment] = useState('');
  const [comments, setComments] = useState<Comment[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  const canViewAll = hasRole('admin') || hasRole('munkaruha');
  const canEditStatus = hasRole('admin') || hasRole('munkaruha');

  useEffect(() => {
    fetchTypes();
    fetchSizes();
    fetchRequests();
  }, [user]);

  const fetchTypes = async () => {
    const { data } = await supabase.from('clothing_types').select('*').order('name');
    if (data) setTypes(data);
  };

  const fetchSizes = async () => {
    const { data } = await supabase.from('clothing_sizes').select('*').order('name');
    if (data) setSizes(data);
  };

  const fetchRequests = async () => {
    if (!user) return;

    let query = supabase
      .from('clothing_requests')
      .select(`
        *,
        profiles(username),
        clothing_types(name),
        clothing_sizes(name)
      `)
      .order('created_at', { ascending: false });

    if (!canViewAll) {
      query = query.eq('user_id', user.id);
    }

    const { data, error } = await query;
    if (error) { toast.error(error.message); return; }
    if (data) setRequests(data);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    const { error } = await supabase.from('clothing_requests').insert({
      user_id: user.id,
      clothing_type_id: selectedType,
      clothing_size_id: selectedSize,
      quantity,
      notes: notes || null,
    });

    if (error) {
      toast.error('Hiba az igény létrehozásakor');
      return;
    }

    setSelectedType('');
    setSelectedSize('');
    setQuantity(1);
    setNotes('');
    toast.success('Munkaruha igény sikeresen elküldve!');
    fetchRequests();
  };

  const updateStatus = async (id: string, newStatus: string) => {
    const { error } = await supabase
      .from('clothing_requests')
      .update({ status: newStatus as any })
      .eq('id', id).select('id').single();

    if (error) {
      toast.error('Hiba a státusz frissítésekor');
    } else {
      toast.success('Státusz frissítve!');
      fetchRequests();
      if (selectedRequest?.id === id) {
        setSelectedRequest({ ...selectedRequest, status: newStatus });
      }
    }
  };

  const markAsReady = async (id: string) => {
    const { error } = await supabase
      .from('clothing_requests')
      .update({ status: 'kesz' as const })
      .eq('id', id).select('id').single();

    if (error) {
      toast.error('Hiba a státusz frissítésekor');
    } else {
      toast.success('Igény készre állítva!');
      if(selectedRequest?.id===id)setSelectedRequest({...selectedRequest,status:'kesz'});
      fetchRequests();
    }
  };

  const deleteRequest = async (id: string) => {
    if (!await confirmAction('Biztosan törölni szeretnéd ezt az igényt?')) return;

    const { error } = await supabase
      .from('clothing_requests')
      .delete()
      .eq('id', id).select('id').single();

    if (error) {
      toast.error('Hiba a törlés során: ' + error.message);
    } else {
      toast.success('Igény törölve!');
      fetchRequests();
      setDialogOpen(false);
      setSelectedRequest(null);
    }
  };

  const archiveRequest = async (id: string) => {
    if (!await confirmAction('Biztosan archiválni szeretnéd ezt az igényt?')) return;

    const { error } = await supabase
      .from('clothing_requests')
      .update({ status: 'archivalva' as const })
      .eq('id', id).select('id').single();

    if (error) {
      toast.error('Hiba az archiválás során: ' + error.message);
    } else {
      toast.success('Igény archiválva! Az Archiválva szűrőben megtalálható.');
      fetchRequests();
      setDialogOpen(false);
      setSelectedRequest(null);
    }
  };

  const exportToExcel = async () => {
    // Fetch active requests for export
    const { data } = await supabase
      .from('clothing_requests')
      .select(`
        *,
        profiles(username),
        clothing_types(name),
        clothing_sizes(name)
      `)
      .in('status', ['bekuldve', 'folyamatban'])
      .order('created_at', { ascending: false });

    if (!data || data.length === 0) {
      toast.error('Nincs exportálható aktív igény');
      return;
    }

    const exportData = data.map(req => ({
      'Felhasználó': req.profiles?.username ?? 'Ismeretlen',
      'Ruhatípus': req.clothing_types?.name ?? 'Ismeretlen',
      'Méret': req.clothing_sizes?.name ?? 'Ismeretlen',
      'Mennyiség': req.quantity,
      'Megjegyzés': req.notes || '',
      'Státusz': req.status === 'bekuldve' ? 'Beküldve' : 'Folyamatban',
      'Beküldve': new Date(req.created_at).toLocaleDateString('hu-HU'),
    }));

    const worksheet = XLSX.utils.json_to_sheet(exportData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Munkaruha igények');
    
    const fileName = `munkaruha_igenyek_${new Date().toISOString().split('T')[0]}.xlsx`;
    XLSX.writeFile(workbook, fileName);
    toast.success('Export sikeres!');
  };

  const fetchComments = async (requestId: string) => {
    const { data } = await supabase
      .from('comments')
      .select('*, profiles(username)')
      .eq('clothing_request_id', requestId)
      .order('created_at', { ascending: true });

    if (data) setComments(data);
  };

  const addComment = async () => {
    if (!selectedRequest || !user || !newComment.trim()) return;

    const { error } = await supabase.from('comments').insert({
      clothing_request_id: selectedRequest.id,
      user_id: user.id,
      content: newComment,
    });

    if (error) {
      toast.error('Hiba a komment hozzáadásakor');
    } else {
      setNewComment('');
      fetchComments(selectedRequest.id);
      toast.success('Komment hozzáadva!');
    }
  };

  const openRequestDialog = (req: ClothingRequest) => {
    setSelectedRequest(req);
    setDialogOpen(true);
    fetchComments(req.id);
  };

  const filteredRequests = requests.filter((req) => {
    const matchesSearch =
      (req.clothing_types?.name ?? 'Ismeretlen').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (req.clothing_sizes?.name ?? 'Ismeretlen').toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus = (statusFilter === 'all' ? req.status !== 'archivalva' : req.status === statusFilter);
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
        title="Munkaruházat"
        subtitle="Igényelj munkaruházati felszerelést"
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 lg:gap-6">
        {/* Submit Form - First on mobile */}
        <div className="lg:col-span-1 order-first lg:order-last">
          <Card className="p-4 lg:p-6 bg-card/50 backdrop-blur border-border lg:sticky lg:top-6">
            <h3 className="text-lg lg:text-xl font-semibold mb-4 lg:mb-6">Új munkaruha igény</h3>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="type">Ruhatípus *</Label>
                <Select value={selectedType} onValueChange={setSelectedType} required>
                  <SelectTrigger>
                    <SelectValue placeholder="Válassz típust" />
                  </SelectTrigger>
                  <SelectContent>
                    {types.map((type) => (
                      <SelectItem key={type.id} value={type.id}>
                        {type.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="size">Méret *</Label>
                <Select value={selectedSize} onValueChange={setSelectedSize} required>
                  <SelectTrigger>
                    <SelectValue placeholder="Válassz méretet" />
                  </SelectTrigger>
                  <SelectContent>
                    {sizes.map((size) => (
                      <SelectItem key={size.id} value={size.id}>
                        {size.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="quantity">Darabszám *</Label>
                <Input
                  id="quantity"
                  type="number"
                  min="1"
                  value={quantity}
                  onChange={(e) => setQuantity(parseInt(e.target.value))}
                  required
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="notes">Megjegyzés</Label>
                <Textarea
                  id="notes"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={3}
                />
              </div>

              <Button type="submit" className="w-full">
                Beküldés
              </Button>
            </form>
          </Card>
        </div>

        {/* Requests List */}
        <div className="lg:col-span-2">
          <Card className="p-4 lg:p-6 bg-card/50 backdrop-blur border-border">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-4 lg:mb-6">
              <h3 className="text-lg lg:text-xl font-semibold flex items-center gap-2">
                <Shirt className="h-5 w-5" />
                Munkaruha igények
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
                {canViewAll && (
                  <Button variant="outline" onClick={exportToExcel}>
                    <Download className="h-4 w-4 mr-2" />
                    <span className="hidden sm:inline">Export</span>
                  </Button>
                )}
              </div>
            </div>

            <div className="space-y-3 lg:space-y-4">
              {filteredRequests.length === 0 ? (
                <p className="text-center text-muted-foreground py-8">Nincsenek igények</p>
              ) : (
                filteredRequests.map((req) => (
                  <Card
                    key={req.id}
                    className="p-3 lg:p-4 hover:bg-primary/5 transition-colors cursor-pointer"
                    onClick={() => openRequestDialog(req)}
                  >
                    <div className="flex justify-between items-start">
                      <div className="flex-1 min-w-0">
                        <h4 className="font-semibold mb-2 truncate">
                          {req.clothing_types?.name ?? 'Ismeretlen'} - {req.clothing_sizes?.name ?? 'Ismeretlen'}
                        </h4>
                        <p className="text-xs lg:text-sm text-muted-foreground mb-2">
                          Mennyiség: {req.quantity} db
                        </p>
                        {req.notes && (
                          <p className="text-xs lg:text-sm text-muted-foreground mb-2 line-clamp-2">
                            {req.notes}
                          </p>
                        )}
                        <div className="flex items-center gap-2 text-xs text-muted-foreground">
                          <Clock className="h-3 w-3 flex-shrink-0" />
                          <span className="truncate">
                            {new Date(req.created_at).toLocaleDateString('hu-HU')}
                            <span className="mx-1">•</span>
                            {req.profiles?.username ?? 'Ismeretlen'}
                          </span>
                        </div>
                      </div>
                      <Badge className={`${getStatusColor(req.status || 'bekuldve')} flex-shrink-0 ml-2`}>
                        {getStatusLabel(req.status || 'bekuldve')}
                      </Badge>
                    </div>
                  </Card>
                ))
              )}
            </div>
          </Card>
        </div>
      </div>

      {/* Request Detail Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center justify-between pr-8">
              <span className="truncate">
                {selectedRequest?.clothing_types.name} - {selectedRequest?.clothing_sizes.name}
              </span>
              {selectedRequest && (
                <Badge className={getStatusColor(selectedRequest.status || 'bekuldve')}>
                  {getStatusLabel(selectedRequest.status || 'bekuldve')}
                </Badge>
              )}
            </DialogTitle>
          </DialogHeader>
          
          {selectedRequest && (
            <div className="space-y-4 lg:space-y-6">
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Clock className="h-4 w-4" />
                {selectedRequest.profiles?.username ?? 'Törölt felhasználó'}
                {' • '}
                {new Date(selectedRequest.created_at).toLocaleDateString('hu-HU')}
              </div>

              <div className="space-y-2">
                <p className="text-sm">
                  <strong>Mennyiség:</strong> {selectedRequest.quantity} db
                </p>
                {selectedRequest.notes && (
                  <p className="text-sm text-muted-foreground">
                    <strong>Megjegyzés:</strong> {selectedRequest.notes}
                  </p>
                )}
              </div>

              <div className="flex gap-2 items-center flex-wrap">
                {canEditStatus && (
                  <>
                    {selectedRequest.status === 'archivalva' ? <Label>Visszaállítás státusza:</Label> : <Label>Státusz:</Label>}
                    <Select
                      value={selectedRequest.status || 'bekuldve'}
                      onValueChange={(val) => updateStatus(selectedRequest.id, val)}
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
                    {selectedRequest.status !== 'archivalva' && <Button variant="outline" onClick={() => archiveRequest(selectedRequest.id)}>
                      <Archive className="h-4 w-4 mr-2" /> Archiválás
                    </Button>}
                  </>
                )}
                {!canEditStatus && selectedRequest.user_id === user?.id && selectedRequest.status !== 'archivalva' && (
                  <Button onClick={() => markAsReady(selectedRequest.id)}>
                    Készre állítás
                  </Button>
                )}
                {(hasRole('admin') || hasRole('munkaruha') || selectedRequest.user_id === user?.id) && (
                  <Button variant="destructive" onClick={() => deleteRequest(selectedRequest.id)}>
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