import { useState, useEffect } from 'react';
import { Home, Lightbulb, Bug, Shirt, User, Settings, LogOut, Sun, Moon, Menu, X } from 'lucide-react';
import { NavLink } from '@/components/NavLink';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { useNavigate } from 'react-router-dom';
import { HelpGuide } from '@/components/HelpGuide';
import { Sheet, SheetContent, SheetTrigger } from '@/components/ui/sheet';

export function Sidebar() {
  const { user, hasRole } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const [username, setUsername] = useState<string>('');
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const fetchUsername = async () => {
      if (user?.id) {
        const { data } = await supabase
          .from('profiles')
          .select('username')
          .eq('id', user.id)
          .single();
        if (data) {
          setUsername(data.username);
        }
      }
    };
    fetchUsername();
  }, [user?.id]);

  const handleLogout = async () => {
    setMobileOpen(false);
    await supabase.auth.signOut();
    toast.success('Sikeres kijelentkezés!');
    navigate('/login');
  };

  const NavItems = () => (
    <>
      <NavLink 
        to="/" 
        className="flex items-center gap-3 rounded-lg px-3 py-2 transition-colors hover:bg-accent"
        onClick={() => setMobileOpen(false)}
      >
        <Home className="h-5 w-5" />
        <span>Kezdőlap</span>
      </NavLink>

      <NavLink 
        to="/otletek" 
        className="flex items-center gap-3 rounded-lg px-3 py-2 transition-colors hover:bg-accent"
        onClick={() => setMobileOpen(false)}
      >
        <Lightbulb className="h-5 w-5" />
        <span>Ötletláda</span>
      </NavLink>

      <NavLink 
        to="/hibak" 
        className="flex items-center gap-3 rounded-lg px-3 py-2 transition-colors hover:bg-accent"
        onClick={() => setMobileOpen(false)}
      >
        <Bug className="h-5 w-5" />
        <span>Hibabejelentés</span>
      </NavLink>

      <NavLink 
        to="/munkaruhazat" 
        className="flex items-center gap-3 rounded-lg px-3 py-2 transition-colors hover:bg-accent"
        onClick={() => setMobileOpen(false)}
      >
        <Shirt className="h-5 w-5" />
        <span>Munkaruházat</span>
      </NavLink>

      <NavLink 
        to="/profil" 
        className="flex items-center gap-3 rounded-lg px-3 py-2 transition-colors hover:bg-accent"
        onClick={() => setMobileOpen(false)}
      >
        <User className="h-5 w-5" />
        <span>Profil</span>
      </NavLink>

      {(hasRole('admin') || hasRole('munkaruha')) && (
        <NavLink 
          to="/admin" 
          className="flex items-center gap-3 rounded-lg px-3 py-2 transition-colors hover:bg-accent"
          onClick={() => setMobileOpen(false)}
        >
          <Settings className="h-5 w-5" />
          <span>Admin</span>
        </NavLink>
      )}
    </>
  );

  const UserSection = () => (
    <div className="border-t border-border p-4 space-y-2">
      <div className="text-sm text-muted-foreground mb-3">
        Bejelentkezve: <span className="font-semibold text-foreground">{username || '...'}</span>
      </div>
      <Button
        variant="outline"
        size="sm"
        onClick={toggleTheme}
        className="w-full justify-start mb-2"
      >
        {theme === 'dark' ? (
          <>
            <Sun className="mr-2 h-4 w-4" />
            Világos téma
          </>
        ) : (
          <>
            <Moon className="mr-2 h-4 w-4" />
            Sötét téma
          </>
        )}
      </Button>
      <Button
        variant="outline"
        size="sm"
        onClick={handleLogout}
        className="w-full justify-start"
      >
        <LogOut className="mr-2 h-4 w-4" />
        Kijelentkezés
      </Button>
    </div>
  );

  // Desktop sidebar
  const DesktopSidebar = () => (
    <aside className="fixed left-0 top-0 z-40 h-screen w-64 border-r border-border bg-card/50 backdrop-blur hidden lg:block">
      <div className="flex h-full flex-col">
        {/* Logo */}
        <div className="flex h-16 items-center border-b border-border px-6">
          <h1 className="text-2xl font-bold bg-gradient-to-r from-primary to-accent bg-clip-text text-transparent">
            Florin
          </h1>
          <div className="ml-8">
            <HelpGuide />
          </div>
        </div>

        {/* Navigation */}
        <nav className="flex-1 space-y-2 p-4">
          <NavItems />
        </nav>

        {/* User info and logout */}
        <UserSection />
      </div>
    </aside>
  );

  // Mobile header with hamburger menu
  const MobileHeader = () => (
    <header className="fixed top-0 left-0 right-0 z-50 h-14 border-b border-border bg-card/95 backdrop-blur flex items-center justify-between px-4 lg:hidden">
      <div className="flex items-center gap-3">
        <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
          <SheetTrigger asChild>
            <Button variant="ghost" size="icon" className="h-9 w-9">
              <Menu className="h-5 w-5" />
            </Button>
          </SheetTrigger>
          <SheetContent side="left" className="w-64 p-0">
            <div className="flex h-full flex-col">
              {/* Logo */}
              <div className="flex h-16 items-center border-b border-border px-6">
                <h1 className="text-2xl font-bold bg-gradient-to-r from-primary to-accent bg-clip-text text-transparent">
                  Florin
                </h1>
                <div className="ml-4">
                  <HelpGuide />
                </div>
              </div>

              {/* Navigation */}
              <nav className="flex-1 space-y-2 p-4">
                <NavItems />
              </nav>

              {/* User info and logout */}
              <UserSection />
            </div>
          </SheetContent>
        </Sheet>
        <h1 className="text-xl font-bold bg-gradient-to-r from-primary to-accent bg-clip-text text-transparent">
          Florin
        </h1>
      </div>
      <div className="flex items-center gap-2">
        <HelpGuide />
        <Button
          variant="ghost"
          size="icon"
          onClick={toggleTheme}
          className="h-9 w-9"
        >
          {theme === 'dark' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
        </Button>
      </div>
    </header>
  );

  return (
    <>
      <DesktopSidebar />
      <MobileHeader />
    </>
  );
}