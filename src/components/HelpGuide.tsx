import { useState } from 'react';
import { HelpCircle, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';

export function HelpGuide() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        onClick={() => setOpen(true)}
        className="h-8 w-8 rounded-full hover:bg-primary/10"
        title="Használati útmutató"
      >
        <HelpCircle className="h-5 w-5" />
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-3xl max-h-[80vh]">
          <DialogHeader>
            <DialogTitle className="text-2xl">Florin Rendszer - Használati Útmutató</DialogTitle>
          </DialogHeader>
          
          <ScrollArea className="h-[60vh] pr-4">
            <Tabs defaultValue="general" className="w-full">
              <TabsList className="w-full flex-wrap h-auto gap-1 mb-4">
                <TabsTrigger value="general">Általános</TabsTrigger>
                <TabsTrigger value="dolgozo">Dolgozó</TabsTrigger>
                <TabsTrigger value="osztalyvezeto">Osztályvezető</TabsTrigger>
                <TabsTrigger value="karbantartas">Karbantartás</TabsTrigger>
                <TabsTrigger value="munkaruha">Munkaruha</TabsTrigger>
                <TabsTrigger value="admin">Admin</TabsTrigger>
              </TabsList>

              <TabsContent value="general" className="space-y-4">
                <div className="space-y-3">
                  <h3 className="text-lg font-semibold text-primary">Üdvözöljük a Florin Rendszerben!</h3>
                  <p className="text-muted-foreground">
                    A Florin egy átfogó belső vállalati rendszer, amely három fő modult tartalmaz:
                  </p>
                  <ul className="list-disc list-inside space-y-2 text-muted-foreground ml-2">
                    <li><strong>Ötletláda:</strong> Javaslatok, fejlesztési ötletek beküldése és kezelése</li>
                    <li><strong>Hibabejelentés:</strong> Műszaki problémák, hibák jelentése</li>
                    <li><strong>Munkaruházat:</strong> Munkaruhák igénylése és nyomon követése</li>
                  </ul>
                  <p className="text-muted-foreground mt-4">
                    A bal oldali menüben navigálhat a különböző modulok között. A jobb felső sarokban 
                    válthat világos és sötét téma között.
                  </p>
                </div>
              </TabsContent>

              <TabsContent value="dolgozo" className="space-y-4">
                <div className="space-y-3">
                  <h3 className="text-lg font-semibold text-primary">Dolgozó szerepkör</h3>
                  <p className="text-muted-foreground">
                    Alapértelmezett szerepkör, minden felhasználó rendelkezik vele.
                  </p>
                  
                  <h4 className="font-semibold mt-4">Jogosultságok:</h4>
                  <ul className="list-disc list-inside space-y-2 text-muted-foreground ml-2">
                    <li>Saját ötletek beküldése (akár névtelenül is)</li>
                    <li>Saját hibabejelentések létrehozása</li>
                    <li>Munkaruha igénylés leadása</li>
                    <li>Saját beküldött elemek megtekintése és szerkesztése</li>
                    <li>Hozzászólás saját beküldésekhez</li>
                    <li>Csak a saját beküldések végleges törlése</li>
                  </ul>

                  <h4 className="font-semibold mt-4">Tippek:</h4>
                  <ul className="list-disc list-inside space-y-2 text-muted-foreground ml-2">
                    <li>Az ötletládában bejelölheti a "Névtelen beküldés" opciót - így senki sem láthatja, ki küldte az ötletet</li>
                    <li>Rendszeresen ellenőrizze beküldéseinek státuszát</li>
                  </ul>
                </div>
              </TabsContent>

              <TabsContent value="osztalyvezeto" className="space-y-4">
                <div className="space-y-3">
                  <h3 className="text-lg font-semibold text-primary">Osztályvezető szerepkör</h3>
                  <p className="text-muted-foreground">
                    Középvezetői szerepkör a hozzárendelt osztályok felügyeletére.
                  </p>
                  
                  <h4 className="font-semibold mt-4">Jogosultságok:</h4>
                  <ul className="list-disc list-inside space-y-2 text-muted-foreground ml-2">
                    <li>Minden dolgozói jogosultság</li>
                    <li>Saját osztály(ok) ötleteinek megtekintése</li>
                    <li>Ötletek státuszának módosítása (elfogadás, elutasítás, folyamatban)</li>
                    <li>Hozzászólás az osztály ötleteihez</li>
                  </ul>

                  <h4 className="font-semibold mt-4">Fontos tudnivalók:</h4>
                  <ul className="list-disc list-inside space-y-2 text-muted-foreground ml-2">
                    <li>Csak a hozzárendelt osztály(ok) adatait látja</li>
                    <li>Hibabejelentésekhez és munkaruhákhoz nincs kiterjesztett hozzáférése</li>
                  </ul>
                </div>
              </TabsContent>

              <TabsContent value="karbantartas" className="space-y-4">
                <div className="space-y-3">
                  <h3 className="text-lg font-semibold text-primary">Karbantartás szerepkör</h3>
                  <p className="text-muted-foreground">
                    Műszaki csapat számára a hibabejelentések kezelésére.
                  </p>
                  
                  <h4 className="font-semibold mt-4">Jogosultságok:</h4>
                  <ul className="list-disc list-inside space-y-2 text-muted-foreground ml-2">
                    <li>Minden dolgozói jogosultság</li>
                    <li>Összes hibabejelentés megtekintése</li>
                    <li>Hibák státuszának módosítása</li>
                    <li>Hozzászólás a hibákhoz</li>
                    <li>Hibák archiválása</li>
                  </ul>

                  <h4 className="font-semibold mt-4">Munkafolyamat:</h4>
                  <ul className="list-disc list-inside space-y-2 text-muted-foreground ml-2">
                    <li><strong>Beküldve:</strong> Új hiba érkezett</li>
                    <li><strong>Folyamatban:</strong> A javítás elkezdődött</li>
                    <li><strong>Kész:</strong> A hiba javítva lett</li>
                    <li><strong>Archiválva:</strong> Lezárt ügy</li>
                  </ul>
                </div>
              </TabsContent>

              <TabsContent value="munkaruha" className="space-y-4">
                <div className="space-y-3">
                  <h3 className="text-lg font-semibold text-primary">Munkaruha szerepkör</h3>
                  <p className="text-muted-foreground">
                    Munkaruházati ügyintézők számára az igénylések kezelésére.
                  </p>
                  
                  <h4 className="font-semibold mt-4">Jogosultságok:</h4>
                  <ul className="list-disc list-inside space-y-2 text-muted-foreground ml-2">
                    <li>Minden dolgozói jogosultság</li>
                    <li>Összes munkaruha igénylés megtekintése</li>
                    <li>Igénylések státuszának módosítása</li>
                    <li>Ruhatípusok és méretek kezelése (hozzáadás, szerkesztés, törlés)</li>
                    <li>Aktív igénylések exportálása Excel formátumba</li>
                    <li>Igénylések archiválása; végleges törlés csak a beküldőnél</li>
                  </ul>

                  <h4 className="font-semibold mt-4">Excel export:</h4>
                  <p className="text-muted-foreground ml-2">
                    A Munkaruházat oldalon az "Export" gombbal exportálhatja a "Beküldve", "Függő" és "Folyamatban" státuszú igényléseket Excel táblázatba.
                  </p>
                </div>
              </TabsContent>

              <TabsContent value="admin" className="space-y-4">
                <div className="space-y-3">
                  <h3 className="text-lg font-semibold text-primary">Admin szerepkör</h3>
                  <p className="text-muted-foreground">
                    Teljes körű rendszergazdai jogosultságok.
                  </p>
                  
                  <h4 className="font-semibold mt-4">Jogosultságok:</h4>
                  <ul className="list-disc list-inside space-y-2 text-muted-foreground ml-2">
                    <li>Minden modul kezelése; mások beküldése csak archiválható</li>
                    <li>Felhasználók létrehozása, szerkesztése, törlése</li>
                    <li>Szerepkörök kiosztása</li>
                    <li>Jelszavak módosítása</li>
                    <li>Osztályok kezelése</li>
                    <li>Ruhatípusok és méretek kezelése</li>
                    <li>Felhasználók importálása CSV fájlból</li>
                  </ul>

                  <h4 className="font-semibold mt-4">Felhasználók importálása:</h4>
                  <p className="text-muted-foreground ml-2 text-sm mb-2">
                    Felhasználókat Excel (.xlsx, .xls) vagy CSV (.csv, .txt) fájlból importálhat.
                  </p>
                  <div className="bg-secondary/50 p-3 rounded-lg mt-2">
                    <p className="text-sm font-mono mb-2">felhasználónév | jelszó</p>
                    <p className="text-sm font-mono mb-2">kovacs.peter | jelszo123</p>
                    <p className="text-sm font-mono">nagy.anna | titkos456</p>
                  </div>
                  <ul className="list-disc list-inside space-y-1 text-muted-foreground ml-2 mt-2 text-sm">
                    <li><strong>Támogatott fájlok:</strong> .xlsx, .xls, .csv, .txt</li>
                    <li><strong>Első sor:</strong> fejléc (automatikusan figyelmen kívül hagyva)</li>
                    <li><strong>CSV elválasztó:</strong> vessző (,) pontosvessző (;) vagy tabulátor</li>
                    <li><strong>Ékezetes nevek:</strong> támogatottak (pl. Józsi, Géza)</li>
                    <li>Importált felhasználók automatikusan "Dolgozó" szerepkört kapnak</li>
                  </ul>
                </div>
              </TabsContent>
            </Tabs>
          </ScrollArea>
        </DialogContent>
      </Dialog>
    </>
  );
}
