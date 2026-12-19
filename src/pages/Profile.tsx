import { useState, useEffect } from 'react';
import { PageHeader } from '@/components/Layout/PageHeader';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

export default function Profile() {
  const { user, userRoles } = useAuth();
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [profile, setProfile] = useState<{ username: string; full_name: string | null; login_fixed?: boolean } | null>(null);

  useEffect(() => {
    if (user) {
      supabase
        .from('profiles')
        .select('username, full_name')
        .eq('id', user.id)
        .single()
        .then(({ data }) => {
          if (data) setProfile(data);
        });
    }
  }, [user]);

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (newPassword !== confirmPassword) {
      toast.error('A jelszavak nem egyeznek!');
      return;
    }

    if (Array.from(newPassword).length < 12 || new TextEncoder().encode(newPassword).length > 72) {
      toast.error('A jelszónak 12–72 karakter hosszúnak kell lennie!');
      return;
    }

    const { error } = await supabase.auth.updateUser({
      password: newPassword
    });

    if (error) {
      toast.error('Hiba a jelszó megváltoztatásakor: ' + error.message);
    } else {
      setNewPassword('');
      setConfirmPassword('');
      toast.success('Jelszó sikeresen megváltoztatva!');
    }
  };

  if (!user || !profile) return <div>Betöltés...</div>;

  return (
    <div>
      <PageHeader
        title="Profil"
        subtitle="Kezeld fiókod beállításait"
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-card/50 backdrop-blur border border-border rounded-xl p-6">
          <h3 className="text-xl font-semibold mb-6">Felhasználói adatok</h3>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Felhasználónév</Label>
              <Input
                value={profile.username}
                disabled
                className="bg-secondary border-border"
              />
            </div>
            {profile.full_name && (
              <div className="space-y-2">
                <Label>Teljes név</Label>
                <Input
                  value={profile.full_name}
                  disabled
                  className="bg-secondary border-border"
                />
              </div>
            )}
            <div className="space-y-2">
              <Label>Szerepkörök</Label>
              <div className="flex flex-wrap gap-2">
                {userRoles.length > 0 ? (
                  userRoles.map(role => (
                    <Badge key={role} variant="secondary">{role}</Badge>
                  ))
                ) : (
                  <span className="text-sm text-muted-foreground">Nincs szerepkör</span>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="bg-card/50 backdrop-blur border border-border rounded-xl p-6">
          <h3 className="text-xl font-semibold mb-6">Jelszó megváltoztatása</h3>
          {import.meta.env.MODE==='demo' && profile.login_fixed ? <p className="text-sm text-muted-foreground">A gyorsbelépési alapfiók jelszava védett.</p> : <form onSubmit={handlePasswordChange} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="newPassword">Új jelszó</Label>
              <Input
                id="newPassword"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Új jelszó (min. 12 karakter)"
                required
                minLength={12}
                maxLength={72}
                className="bg-secondary border-border"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="confirmPassword">Jelszó megerősítése</Label>
              <Input
                id="confirmPassword"
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Jelszó megerősítése"
                required
                minLength={12}
                maxLength={72}
                className="bg-secondary border-border"
              />
            </div>
            <Button type="submit" className="w-full">
              Jelszó módosítása
            </Button>
          </form>}
        </div>
      </div>
    </div>
  );
}
