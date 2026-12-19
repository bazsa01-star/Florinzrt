import { useConfirmAction } from '@/hooks/use-confirm-action';
import type { Database } from '@/integrations/supabase/types';
import { useState, useEffect, useRef } from 'react';
import { PageHeader } from '@/components/Layout/PageHeader';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Card } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';
import { Users, Shirt, Building2, Pencil, Trash2, Plus, Upload, Info } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import * as XLSX from 'xlsx';

interface Profile {
  login_ready?: boolean;
  login_fixed?: boolean;
  id: string;
  username: string;
  full_name: string | null;
  user_roles: { role: string }[];
  user_departments?: { department_id: string }[];
}

interface ClothingType {
  id: string;
  name: string;
}

interface ClothingSize {
  id: string;
  name: string;
}

interface Department {
  id: string;
  name: string;
}

export default function Admin() {
  const { confirmAction, confirmation } = useConfirmAction();
  const { hasRole } = useAuth();
  const [users, setUsers] = useState<Profile[]>([]);
  const [clothingTypes, setClothingTypes] = useState<ClothingType[]>([]);
  const [clothingSizes, setClothingSizes] = useState<ClothingSize[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  // New user form
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [selectedRoles, setSelectedRoles] = useState<string[]>([]);
  const [selectedUserDepts, setSelectedUserDepts] = useState<string[]>([]);
  
  // Edit user
  const [editingUser, setEditingUser] = useState<Profile | null>(null);
  const [editUsername, setEditUsername] = useState('');
  const [editPassword, setEditPassword] = useState('');
  const [editRoles, setEditRoles] = useState<string[]>([]);
  const [editUserDepts, setEditUserDepts] = useState<string[]>([]);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  
  // Clothing type form
  const [newClothingType, setNewClothingType] = useState('');
  const [editingClothingType, setEditingClothingType] = useState<ClothingType | null>(null);
  const [editClothingTypeName, setEditClothingTypeName] = useState('');
  
  // Clothing size form
  const [newClothingSize, setNewClothingSize] = useState('');
  const [editingClothingSize, setEditingClothingSize] = useState<ClothingSize | null>(null);
  const [editClothingSizeName, setEditClothingSizeName] = useState('');
  
  // Department form
  const [newDepartment, setNewDepartment] = useState('');
  const [editingDepartment, setEditingDepartment] = useState<Department | null>(null);
  const [editDepartmentName, setEditDepartmentName] = useState('');

  const roles = ['igazgato', 'osztalyvezeto', 'dolgozo', 'admin', 'karbantartas', 'munkaruha'];
  const canManageClothing = hasRole('admin') || hasRole('munkaruha');

  useEffect(() => {
    if (hasRole('admin')) {
      fetchUsers();
      fetchDepartments();
    }
    if (canManageClothing) {
      fetchClothingTypes();
      fetchClothingSizes();
    }
  }, [hasRole]);

  const fetchUsers = async () => {
    const { data } = await supabase
      .from('profiles')
      .select(`*, user_roles(role), user_departments(department_id)`)
      .order('username');
    if (data) setUsers(data);
  };

  const fetchClothingTypes = async () => {
    const { data } = await supabase.from('clothing_types').select('*').order('name');
    if (data) setClothingTypes(data);
  };

  const fetchClothingSizes = async () => {
    const { data } = await supabase.from('clothing_sizes').select('*').order('name');
    if (data) setClothingSizes(data);
  };

  const fetchDepartments = async () => {
    const { data } = await supabase.from('departments').select('*').order('name');
    if (data) setDepartments(data);
  };

  // User management using edge function
  const handleAddUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (Array.from(password).length < 8 || new TextEncoder().encode(password).length > 72) {
      toast.error('A jelszó legalább 8 karakter, legfeljebb 72 bájt legyen!');
      return;
    }
    setLoading(true);

    try {
      const { data, error } = await supabase.functions.invoke('create-user', {
        body: { username, password, roles: selectedRoles, departments: selectedUserDepts }
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      setUsername('');
      setPassword('');
      setSelectedRoles([]);
      setSelectedUserDepts([]);
      toast.success('Felhasználó sikeresen hozzáadva!');
      fetchUsers();
    } catch (error: any) {
      toast.error('Hiba a felhasználó létrehozásakor: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  const openEditUser = (user: Profile) => {
    setEditingUser(user);
    setEditUsername(user.username);
    setEditPassword('');
    setEditRoles(user.user_roles.map(r => r.role));
    setEditUserDepts(user.user_departments?.map(d => d.department_id) || []);
    setEditDialogOpen(true);
  };

  const handleEditUser = async () => {
    if (!editingUser) return;
    const min = import.meta.env.MODE === 'demo' && editingUser.login_ready === false ? 8 : 12;
    if (editPassword && (Array.from(editPassword).length < min || new TextEncoder().encode(editPassword).length > 72)) {
      toast.error('A jelszó legalább ' + min + ' karakter, legfeljebb 72 bájt legyen!');
      return;
    }
    setLoading(true);

    try {
      // Use edge function to update user (username and password)
      const updatePayload: { userId: string; username?: string; password?: string } = {
        userId: editingUser.id
      };
      
      if (editUsername.trim() !== editingUser.username) {
        updatePayload.username = editUsername.trim();
      }
      
      if (editPassword) {
        updatePayload.password = editPassword;
      }

      if (import.meta.env.MODE === 'demo') {
        // Commit identity, password, roles and departments as one versioned demo save.
        const { data, error } = await supabase.functions.invoke('update-user', {
          body: {...updatePayload, roles: editRoles, departments: editUserDepts}
        });
        if (error) throw error;
        if (data?.error) throw new Error(data.error);
      } else {
      if (updatePayload.username || updatePayload.password) {
        const { data, error } = await supabase.functions.invoke('update-user', {
          body: updatePayload
        });

        if (error) throw error;
        if (data?.error) throw new Error(data.error);
      }

      // Assignments are committed together; no partial role/department updates.
      const { error: assignmentError } = await supabase.rpc('admin_set_user_assignments', {
        _user_id: editingUser.id,
        _roles: editRoles as Database['public']['Enums']['app_role'][],
        _departments: editUserDepts,
      });
      if (assignmentError) throw assignmentError;

      }
      setEditDialogOpen(false);
      setEditingUser(null);
      setEditPassword('');
      toast.success('Felhasználó frissítve!');
      fetchUsers();
    } catch (error: any) {
      toast.error('Hiba a felhasználó frissítésekor: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  const deleteUser = async (id: string) => {
    if (!await confirmAction('Biztosan törlöd a felhasználót? Beküldéssel vagy hozzászólással rendelkező felhasználó nem törölhető.')) return;

    try {
      const { data, error } = await supabase.functions.invoke('delete-user', {
        body: { userId: id }
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      toast.success('Felhasználó törölve!');
      fetchUsers();
    } catch (error: any) {
      toast.error('Hiba a felhasználó törlésekor: ' + error.message);
    }
  };

  // Excel/CSV import
  const handleExcelImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setLoading(true);
    
    try {
      let dataLines: string[][] = [];
      const fileName = file.name.toLowerCase();
      
      // Handle Excel files (.xlsx, .xls)
      if (fileName.endsWith('.xlsx') || fileName.endsWith('.xls')) {
        const arrayBuffer = await file.arrayBuffer();
        const workbook = XLSX.read(arrayBuffer, { type: 'array' });
        const sheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheetName];
        const jsonData = XLSX.utils.sheet_to_json<string[]>(worksheet, { header: 1 });
        
        // Skip header row
        dataLines = jsonData.slice(1).map(row => row.map(cell => String(cell || '').trim()));
      } else {
        // Handle CSV/TXT files
        const text = await file.text();
        const lines = text.split('\n').filter(line => line.trim());
        
        // Skip header row
        dataLines = lines.slice(1).map(line => 
          line.split(/[,;\t]/).map(s => s.trim().replace(/"/g, ''))
        );
      }
      
      let successCount = 0;
      let errorCount = 0;
      
      for (const row of dataLines) {
        const [username, password] = row;
        
        if (!username || Array.from(password ?? '').length < 8 || new TextEncoder().encode(password ?? '').length > 72) {
          errorCount++;
          continue;
        }
        
        try {
          const { data, error } = await supabase.functions.invoke('create-user', {
            body: { username, password, roles: ['dolgozo'] }
          });
          
          if (error || data?.error) {
            errorCount++;
          } else {
            successCount++;
          }
        } catch {
          errorCount++;
        }
      }
      
      toast.success(`Import kész: ${successCount} sikeres, ${errorCount} hibás`);
      fetchUsers();
    } catch (error) {
      toast.error('Hiba az importálás során');
    } finally {
      setLoading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  // Clothing types management
  const addClothingType = async () => {
    if (!newClothingType.trim()) return;
    
    const { error } = await supabase.from('clothing_types').insert({ name: newClothingType });
    if (error) {
      toast.error('Hiba: ' + error.message);
    } else {
      setNewClothingType('');
      toast.success('Ruhatípus hozzáadva!');
      fetchClothingTypes();
    }
  };

  const updateClothingType = async () => {
    if (!editingClothingType) return;
    
    const { error } = await supabase
      .from('clothing_types')
      .update({ name: editClothingTypeName })
      .eq('id', editingClothingType.id).select('id').single();
      
    if (error) {
      toast.error('Hiba: ' + error.message);
    } else {
      setEditingClothingType(null);
      toast.success('Ruhatípus frissítve!');
      fetchClothingTypes();
    }
  };

  const deleteClothingType = async (id: string) => {
    if (!await confirmAction('Biztosan törölni szeretnéd?')) return;
    
    const { error } = await supabase.from('clothing_types').delete().eq('id', id).select('id').single();
    if (error) {
      toast.error('Hiba: ' + error.message);
    } else {
      toast.success('Ruhatípus törölve!');
      fetchClothingTypes();
    }
  };

  // Clothing sizes management
  const addClothingSize = async () => {
    if (!newClothingSize.trim()) return;
    
    const { error } = await supabase.from('clothing_sizes').insert({ name: newClothingSize });
    if (error) {
      toast.error('Hiba: ' + error.message);
    } else {
      setNewClothingSize('');
      toast.success('Méret hozzáadva!');
      fetchClothingSizes();
    }
  };

  const updateClothingSize = async () => {
    if (!editingClothingSize) return;
    
    const { error } = await supabase
      .from('clothing_sizes')
      .update({ name: editClothingSizeName })
      .eq('id', editingClothingSize.id).select('id').single();
      
    if (error) {
      toast.error('Hiba: ' + error.message);
    } else {
      setEditingClothingSize(null);
      toast.success('Méret frissítve!');
      fetchClothingSizes();
    }
  };

  const deleteClothingSize = async (id: string) => {
    if (!await confirmAction('Biztosan törölni szeretnéd?')) return;
    
    const { error } = await supabase.from('clothing_sizes').delete().eq('id', id).select('id').single();
    if (error) {
      toast.error('Hiba: ' + error.message);
    } else {
      toast.success('Méret törölve!');
      fetchClothingSizes();
    }
  };

  // Departments management
  const addDepartment = async () => {
    if (!newDepartment.trim()) return;
    
    const { error } = await supabase.from('departments').insert({ name: newDepartment });
    if (error) {
      toast.error('Hiba: ' + error.message);
    } else {
      setNewDepartment('');
      toast.success('Osztály hozzáadva!');
      fetchDepartments();
    }
  };

  const updateDepartment = async () => {
    if (!editingDepartment) return;
    
    const { error } = await supabase
      .from('departments')
      .update({ name: editDepartmentName })
      .eq('id', editingDepartment.id).select('id').single();
      
    if (error) {
      toast.error('Hiba: ' + error.message);
    } else {
      setEditingDepartment(null);
      toast.success('Osztály frissítve!');
      fetchDepartments();
    }
  };

  const deleteDepartment = async (id: string) => {
    if (!await confirmAction('Biztosan törölni szeretnéd?')) return;
    
    const { error } = await supabase.from('departments').delete().eq('id', id).select('id').single();
    if (error) {
      toast.error('Hiba: ' + error.message);
    } else {
      toast.success('Osztály törölve!');
      fetchDepartments();
    }
  };

  const getDepartmentName = (deptId: string) => {
    return departments.find(d => d.id === deptId)?.name || deptId;
  };

  if (!hasRole('admin') && !hasRole('munkaruha')) {
    return (
      <div>
        <PageHeader title="Adminisztráció" subtitle="Nincs jogosultságod ehhez az oldalhoz" />
      </div>
    );
  }

  return (
    <div>
      {confirmation}
      <PageHeader
        title="Adminisztráció"
        subtitle="Rendszerbeállítások és felhasználók kezelése"
      />

      <Tabs defaultValue={hasRole('admin') ? 'users' : 'clothing'} className="space-y-6">
        <TabsList className="bg-card/50 border border-border">
          {hasRole('admin') && (
            <TabsTrigger value="users" className="gap-2">
              <Users className="h-4 w-4" /> Felhasználók
            </TabsTrigger>
          )}
          {canManageClothing && (
            <TabsTrigger value="clothing" className="gap-2">
              <Shirt className="h-4 w-4" /> Munkaruha típusok
            </TabsTrigger>
          )}
          {hasRole('admin') && (
            <TabsTrigger value="departments" className="gap-2">
              <Building2 className="h-4 w-4" /> Osztályok
            </TabsTrigger>
          )}
        </TabsList>

        {/* Users Tab */}
        <TabsContent value="users">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2">
              <Card className="p-6 bg-card/50 backdrop-blur border-border">
                <div className="flex items-center justify-between mb-6">
                  <h3 className="text-xl font-semibold">Felhasználók</h3>
                  <div className="flex items-center gap-2">
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button variant="ghost" size="icon" className="h-8 w-8">
                          <Info className="h-4 w-4" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent side="left" className="max-w-sm">
                        <p className="font-semibold mb-2">Import formátum:</p>
                        <div className="bg-secondary/50 p-2 rounded text-xs font-mono mb-2">
                          felhasználónév,jelszó<br/>
                          kovacs.peter,jelszo123<br/>
                          nagy.anna,titkos456
                        </div>
                        <ul className="text-xs space-y-1">
                          <li>• Fájl: .xlsx, .xls, .csv vagy .txt</li>
                          <li>• CSV elválasztó: vessző, pontosvessző vagy tab</li>
                          <li>• Első sor: fejléc (figyelmen kívül hagyva)</li>
                          <li>• Jelszó: legalább 8 karakter</li>
                        </ul>
                      </TooltipContent>
                    </Tooltip>
                    <input
                      type="file"
                      ref={fileInputRef}
                      accept=".csv,.txt,.xls,.xlsx"
                      onChange={handleExcelImport}
                      className="hidden"
                    />
                    <Button 
                      variant="outline" 
                      onClick={() => fileInputRef.current?.click()}
                      disabled={loading}
                    >
                      <Upload className="h-4 w-4 mr-2" />
                      Importálás
                    </Button>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="border-b border-border">
                        <th className="text-left py-3 px-4 font-semibold">Felhasználónév</th>
                        <th className="text-left py-3 px-4 font-semibold">Szerepkörök</th>
                        <th className="text-left py-3 px-4 font-semibold">Osztályok</th>
                        <th className="text-left py-3 px-4 font-semibold">Műveletek</th>
                      </tr>
                    </thead>
                    <tbody>
                      {users.map((user) => (
                        <tr key={user.id} className="border-b border-border hover:bg-primary/5">
                          <td className="py-3 px-4">{user.username}</td>
                          <td className="py-3 px-4">
                            <div className="flex flex-wrap gap-1">
                              {user.user_roles.map((ur, idx) => (
                                <span key={idx} className="text-xs bg-primary/10 text-primary px-2 py-1 rounded">
                                  {ur.role}
                                </span>
                              ))}
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex flex-wrap gap-1">
                              {user.user_departments?.map((ud, idx) => (
                                <span key={idx} className="text-xs bg-secondary px-2 py-1 rounded">
                                  {getDepartmentName(ud.department_id)}
                                </span>
                              ))}
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex gap-2">
                              <Button size="sm" variant="outline" onClick={() => openEditUser(user)}>
                                <Pencil className="h-4 w-4" />
                              </Button>
                              <Button size="sm" variant="destructive" onClick={() => deleteUser(user.id)}>
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            </div>

            <div className="lg:col-span-1">
              <Card className="p-6 bg-card/50 backdrop-blur border-border">
                <h3 className="text-xl font-semibold mb-6">Új felhasználó</h3>
                <form onSubmit={handleAddUser} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="username">Felhasználónév</Label>
                    <Input
                      id="username"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      className="bg-secondary border-border"
                      required
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="password">Jelszó (minimum 8 karakter)</Label>
                    <Input
                      id="password"
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="bg-secondary border-border"
                      required
                      minLength={8}
                      maxLength={72}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label>Osztályok (osztályvezetőknél)</Label>
                    <div className="space-y-2 max-h-32 overflow-y-auto border border-border rounded-lg p-2">
                      {departments.map(dept => (
                        <div key={dept.id} className="flex items-center space-x-2">
                          <Checkbox
                            id={`dept-${dept.id}`}
                            checked={selectedUserDepts.includes(dept.id)}
                            onCheckedChange={(checked) => {
                              if (checked) {
                                setSelectedUserDepts([...selectedUserDepts, dept.id]);
                              } else {
                                setSelectedUserDepts(selectedUserDepts.filter(d => d !== dept.id));
                              }
                            }}
                          />
                          <Label htmlFor={`dept-${dept.id}`} className="font-normal cursor-pointer">
                            {dept.name}
                          </Label>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label>Szerepkörök</Label>
                    <div className="space-y-2 border border-border rounded-lg p-2">
                      {roles.map(role => (
                        <div key={role} className="flex items-center space-x-2">
                          <Checkbox
                            id={role}
                            checked={selectedRoles.includes(role)}
                            onCheckedChange={(checked) => {
                              if (checked) {
                                setSelectedRoles([...selectedRoles, role]);
                              } else {
                                setSelectedRoles(selectedRoles.filter(r => r !== role));
                              }
                            }}
                          />
                          <Label htmlFor={role} className="font-normal cursor-pointer">
                            {role}
                          </Label>
                        </div>
                      ))}
                    </div>
                  </div>

                  <Button type="submit" className="w-full" disabled={loading}>
                    <Plus className="h-4 w-4 mr-2" /> {loading ? 'Létrehozás...' : 'Felhasználó hozzáadása'}
                  </Button>
                </form>
              </Card>
            </div>
          </div>
        </TabsContent>

        {/* Clothing Tab */}
        <TabsContent value="clothing">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Clothing Types */}
            <Card className="p-6 bg-card/50 backdrop-blur border-border">
              <h3 className="text-xl font-semibold mb-6">Ruhatípusok</h3>
              <div className="flex gap-2 mb-4">
                <Input
                  placeholder="Új ruhatípus..."
                  value={newClothingType}
                  onChange={(e) => setNewClothingType(e.target.value)}
                  className="bg-secondary border-border"
                />
                <Button onClick={addClothingType}>
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
              <div className="space-y-2">
                {clothingTypes.map((type) => (
                  <div key={type.id} className="flex items-center justify-between p-3 border border-border rounded-lg">
                    {editingClothingType?.id === type.id ? (
                      <>
                        <Input
                          value={editClothingTypeName}
                          onChange={(e) => setEditClothingTypeName(e.target.value)}
                          className="flex-1 mr-2"
                        />
                        <Button size="sm" onClick={updateClothingType}>Mentés</Button>
                        <Button size="sm" variant="ghost" onClick={() => setEditingClothingType(null)}>Mégse</Button>
                      </>
                    ) : (
                      <>
                        <span>{type.name}</span>
                        <div className="flex gap-2">
                          <Button size="sm" variant="outline" onClick={() => {
                            setEditingClothingType(type);
                            setEditClothingTypeName(type.name);
                          }}>
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button size="sm" variant="destructive" onClick={() => deleteClothingType(type.id)}>
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </>
                    )}
                  </div>
                ))}
              </div>
            </Card>

            {/* Clothing Sizes */}
            <Card className="p-6 bg-card/50 backdrop-blur border-border">
              <h3 className="text-xl font-semibold mb-6">Méretek</h3>
              <div className="flex gap-2 mb-4">
                <Input
                  placeholder="Új méret..."
                  value={newClothingSize}
                  onChange={(e) => setNewClothingSize(e.target.value)}
                  className="bg-secondary border-border"
                />
                <Button onClick={addClothingSize}>
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
              <div className="space-y-2">
                {clothingSizes.map((size) => (
                  <div key={size.id} className="flex items-center justify-between p-3 border border-border rounded-lg">
                    {editingClothingSize?.id === size.id ? (
                      <>
                        <Input
                          value={editClothingSizeName}
                          onChange={(e) => setEditClothingSizeName(e.target.value)}
                          className="flex-1 mr-2"
                        />
                        <Button size="sm" onClick={updateClothingSize}>Mentés</Button>
                        <Button size="sm" variant="ghost" onClick={() => setEditingClothingSize(null)}>Mégse</Button>
                      </>
                    ) : (
                      <>
                        <span>{size.name}</span>
                        <div className="flex gap-2">
                          <Button size="sm" variant="outline" onClick={() => {
                            setEditingClothingSize(size);
                            setEditClothingSizeName(size.name);
                          }}>
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button size="sm" variant="destructive" onClick={() => deleteClothingSize(size.id)}>
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </>
                    )}
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </TabsContent>

        {/* Departments Tab */}
        <TabsContent value="departments">
          <Card className="p-6 bg-card/50 backdrop-blur border-border max-w-2xl">
            <h3 className="text-xl font-semibold mb-6">Osztályok kezelése</h3>
            <div className="flex gap-2 mb-4">
              <Input
                placeholder="Új osztály neve..."
                value={newDepartment}
                onChange={(e) => setNewDepartment(e.target.value)}
                className="bg-secondary border-border"
              />
              <Button onClick={addDepartment}>
                <Plus className="h-4 w-4" />
              </Button>
            </div>
            <div className="space-y-2">
              {departments.map((dept) => (
                <div key={dept.id} className="flex items-center justify-between p-3 border border-border rounded-lg">
                  {editingDepartment?.id === dept.id ? (
                    <>
                      <Input
                        value={editDepartmentName}
                        onChange={(e) => setEditDepartmentName(e.target.value)}
                        className="flex-1 mr-2"
                      />
                      <Button size="sm" onClick={updateDepartment}>Mentés</Button>
                      <Button size="sm" variant="ghost" onClick={() => setEditingDepartment(null)}>Mégse</Button>
                    </>
                  ) : (
                    <>
                      <span>{dept.name}</span>
                      <div className="flex gap-2">
                        <Button size="sm" variant="outline" onClick={() => {
                          setEditingDepartment(dept);
                          setEditDepartmentName(dept.name);
                        }}>
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button size="sm" variant="destructive" onClick={() => deleteDepartment(dept.id)}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </>
                  )}
                </div>
              ))}
            </div>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Edit User Dialog */}
      <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Felhasználó szerkesztése</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Felhasználónév</Label>
              {import.meta.env.MODE === 'demo' && editingUser?.login_fixed && <p className="text-sm text-muted-foreground">A két gyorsbelépési alapfiók neve és jelszava védett. A többi fiók szerkeszthető.</p>}
              <Input
                value={editUsername}
                disabled={import.meta.env.MODE === 'demo' && editingUser?.login_fixed}
                onChange={(e) => setEditUsername(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>Új jelszó (hagyd üresen, ha nem akarod módosítani)</Label>
              {import.meta.env.MODE === 'demo' && editingUser?.login_ready === false && <p className="text-sm text-amber-600">Ehhez a korábban létrehozott fiókhoz még nincs mentett jelszó. Adj meg legalább 8 karaktert a belépés aktiválásához.</p>}
              <Input
                type="password"
                value={editPassword}
                disabled={import.meta.env.MODE === 'demo' && editingUser?.login_fixed}
                onChange={(e) => setEditPassword(e.target.value)}
                placeholder="Új jelszó..."
              />
            </div>
            <div className="space-y-2">
              <Label>Osztályok (osztályvezetőknél)</Label>
              <div className="space-y-2 max-h-32 overflow-y-auto border border-border rounded-lg p-2">
                {departments.map(dept => (
                  <div key={dept.id} className="flex items-center space-x-2">
                    <Checkbox
                      id={`edit-dept-${dept.id}`}
                      checked={editUserDepts.includes(dept.id)}
                      onCheckedChange={(checked) => {
                        if (checked) {
                          setEditUserDepts([...editUserDepts, dept.id]);
                        } else {
                          setEditUserDepts(editUserDepts.filter(d => d !== dept.id));
                        }
                      }}
                    />
                    <Label htmlFor={`edit-dept-${dept.id}`} className="font-normal cursor-pointer">
                      {dept.name}
                    </Label>
                  </div>
                ))}
              </div>
            </div>
            <div className="space-y-2">
              <Label>Szerepkörök</Label>
              <div className="space-y-2 border border-border rounded-lg p-2">
                {roles.map(role => (
                  <div key={role} className="flex items-center space-x-2">
                    <Checkbox
                      id={`edit-${role}`}
                      checked={editRoles.includes(role)}
                      onCheckedChange={(checked) => {
                        if (checked) {
                          setEditRoles([...editRoles, role]);
                        } else {
                          setEditRoles(editRoles.filter(r => r !== role));
                        }
                      }}
                    />
                    <Label htmlFor={`edit-${role}`} className="font-normal cursor-pointer">
                      {role}
                    </Label>
                  </div>
                ))}
              </div>
            </div>
            <Button onClick={handleEditUser} className="w-full" disabled={loading}>
              {loading ? 'Mentés...' : 'Mentés'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
