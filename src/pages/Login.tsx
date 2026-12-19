import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';

export default function Login() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [loading, setLoading] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');

  // Redirect if already logged in
  if (user) {
    navigate('/');
    return null;
  }

  if (import.meta.env.MODE === 'demo') {
    const enter = async (role: 'admin' | 'worker') => {
      const { error } = await supabase.auth.signInWithPassword({ email: `demo-${role}@demo.invalid`, password: '' });
      if (error) toast.error(error.message);
      else navigate('/');
    };
    const enterNamed = async (e: React.FormEvent) => {
      e.preventDefault();
      setLoading(true);
      try {
        const { error } = await supabase.auth.signInWithPassword({email:username,password});
        if(error) toast.error(error.message);
        else navigate('/');
      } finally {setLoading(false);}
    };
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-background via-background to-primary/5 p-4">
        <Card className="w-full max-w-md shadow-2xl">
          <CardHeader>
            <CardTitle className="text-3xl font-bold text-primary">Florin Rendszer</CardTitle>
            <CardDescription>Elkülönített tesztfelület – fiktív felhasználók és szimulált szerepkörök.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <form onSubmit={enterNamed} className="space-y-3">
              <Label htmlFor="demo-username">Tesztfelhasználónév</Label>
              <Input id="demo-username" value={username} onChange={e=>setUsername(e.target.value)} placeholder="István" required disabled={loading} autoComplete="off" />
              <Label htmlFor="demo-password">Tesztjelszó</Label>
              <Input id="demo-password" type="password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="123" required disabled={loading} autoComplete="off" />
              <Button type="submit" className="w-full" disabled={loading}>{loading?'Belépés…':'Belépés tesztfiókkal'}</Button>
            </form>
            <div className="border-t my-3" />
            <Button className="w-full" onClick={() => enter('admin')}>Belépés tesztadminisztrátorként</Button>
            <Button className="w-full" variant="outline" onClick={() => enter('worker')}>Belépés tesztdolgozóként</Button>
            <p className="text-sm text-muted-foreground">A tesztadatok a privát Site adatbázisában mentődnek. Ne adj meg valódi céges adatot vagy jelszót.</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    // Sanitize username for email: convert accented chars, remove special chars
    const accentMap: Record<string, string> = {
      'á': 'a', 'é': 'e', 'í': 'i', 'ó': 'o', 'ö': 'o', 'ő': 'o', 'ú': 'u', 'ü': 'u', 'ű': 'u',
      'Á': 'a', 'É': 'e', 'Í': 'i', 'Ó': 'o', 'Ö': 'o', 'Ő': 'o', 'Ú': 'u', 'Ü': 'u', 'Ű': 'u'
    };
    const sanitizedUsername = username
      .trim()
      .toLowerCase()
      .split('')
      .map((char: string) => accentMap[char] || char)
      .join('')
      .replace(/[^a-z0-9._-]/g, '')
      .substring(0, 50);

    const email = `${sanitizedUsername}@florin.internal`;

    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      toast.error('Bejelentkezési hiba: ' + error.message);
    } else {
      toast.success('Sikeres bejelentkezés!');
      navigate('/');
    }
    setLoading(false);
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-background via-background to-primary/5 p-4">
      <Card className="w-full max-w-md shadow-2xl border-border/50 backdrop-blur">
        <CardHeader className="space-y-1">
          <CardTitle className="text-3xl font-bold text-center bg-gradient-to-r from-primary to-accent bg-clip-text text-transparent">
            Florin Rendszer
          </CardTitle>
          <CardDescription className="text-center text-muted-foreground">
            Munkahelyi belső kommunikációs platform
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleLogin} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="username">Felhasználónév</Label>
              <Input
                id="username"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                disabled={loading}
                className="bg-secondary border-border"
                autoComplete="username"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Jelszó</Label>
              <Input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                disabled={loading}
                className="bg-secondary border-border"
                autoComplete="current-password"
              />
            </div>
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? 'Bejelentkezés...' : 'Bejelentkezés'}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
