# Welcome to your Lovable project

## Project info

**URL**: https://lovable.dev/projects/b220d052-a05e-48d0-8691-3f3488eed14d

## How can I edit this code?

There are several ways of editing your application.

**Use Lovable**

Simply visit the [Lovable Project](https://lovable.dev/projects/b220d052-a05e-48d0-8691-3f3488eed14d) and start prompting.

Changes made via Lovable will be committed automatically to this repo.

**Use your preferred IDE**

If you want to work locally using your own IDE, you can clone this repo and push changes. Pushed changes will also be reflected in Lovable.

The only requirement is having Node.js & npm installed - [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating)

Follow these steps:

```sh
# Step 1: Clone the repository using the project's Git URL.
git clone <YOUR_GIT_URL>

# Step 2: Navigate to the project directory.
cd <YOUR_PROJECT_NAME>

# Step 3: Install the necessary dependencies.
npm i

# Step 4: Start the development server with auto-reloading and an instant preview.
npm run dev
```

**Edit a file directly in GitHub**

- Navigate to the desired file(s).
- Click the "Edit" button (pencil icon) at the top right of the file view.
- Make your changes and commit the changes.

**Use GitHub Codespaces**

- Navigate to the main page of your repository.
- Click on the "Code" button (green button) near the top right.
- Select the "Codespaces" tab.
- Click on "New codespace" to launch a new Codespace environment.
- Edit files directly within the Codespace and commit and push your changes once you're done.

## What technologies are used for this project?

This project is built with:

- Vite
- TypeScript
- React
- shadcn-ui
- Tailwind CSS

## How can I deploy this project?

Simply open [Lovable](https://lovable.dev/projects/b220d052-a05e-48d0-8691-3f3488eed14d) and click on Share -> Publish.

## Can I connect a custom domain to my Lovable project?

Yes, you can!

To connect a domain, navigate to Project > Settings > Domains and click Connect Domain.

Read more here: [Setting up a custom domain](https://docs.lovable.dev/features/custom-domain#custom-domain)

## Biztonsági felülvizsgálati változat

Az eredeti publikált ZIP-től elkülönített, **nem élesített** fejlesztési változat.
A projekt környezeti változóit a `.env.example` alapján, elkülönített
Supabase tesztprojekt adataival kell beállítani. Ne használd az eredeti éles
projekt kulcsait, és ne futtasd a migrációkat az éles adatbázison ellenőrzés nélkül.

### Változások
- A fiókkezelő Edge Functions a bearer felhasználói tokenjét a Supabase Auth
  segítségével ellenőrzik, majd az adatbázisból ellenőrzik az admin szerepkört.
- A tesztadmin létrehozó funkció letiltva; a korábbi beégetett tesztfiók-seedek
  eltávolítva a friss telepítési változatból. Meglévő rendszerben a régi fiókok
  külön felülvizsgálata, jelszócseréje és szükség esetén visszavonása szükséges.
- Új RLS migráció: hitelesítés nélküli hozzáférés kizárása, osztályvezetői
  hatókör, kapcsolatok és kommentek szűkítése. A névtelen ötletbeküldés
  hitelesített, atomi RPC-n keresztül történik, a szerző eltárolása nélkül.
- Minimum 12 karakteres új jelszó az alkalmazási felületen és admin műveleteknél.
  A Supabase Auth szerveroldali jelszóházirendjét külön is be kell állítani.
- Nincs valódi .env a fejlesztési változatban.

### Ellenőrzés
`node --test tests/admin-auth.test.mjs`: 7 helyi egységteszt.
Ezek mockolt hitelesítést és szerepkörlekérdezést használnak; nem igazolják
az éles szolgáltatás állapotát. A teljes frontend build függőségei nem
álltak rendelkezésre az offline környezetben; PostgreSQL/Supabase és Deno
integrációs ellenőrzés még szükséges.

Következő lépések izolált tesztprojektben: teljes npm build, SQL-migráció
validálása és szerepkörönkénti RLS-próbák, valós JWT tesztek, fiókkezelési
hibakezelés/atomi műveletek, admin MFA és session policy, valamint XSS/CSP
és munkamenettárolási felülvizsgálat. A migráció és a frontend RPC-váltása
összehangoltan tesztelendő és telepítendő. Éles módosítás külön jóváhagyással.

A nyilvános GitHub-történetben szereplő korábbi ZIP és hitelesítő adatok
nem válnak titkossá a javított ágtól. A repository hozzáférését és az
esetleg érintett fiókokat külön kell ellenőrizni.

### Második tesztelési szakasz
- A fiókok jogosultság- és osztálybeállításai egyetlen tranzakcióban mentődnek.
- A helyi tesztprojektben a nyilvános önregisztráció ki van kapcsolva.
- A GitHub Actions konfiguráció csak elkülönített tesztelést végez; nincs éles
  hozzáférés, éles kulcs vagy telepítési lépés. A build artifact önmagában nem
  működő bejelentkezési környezet: az elkülönített Auth/API is szükséges.
- A Supabase pgTAP tesztek 15 állítást tartalmaznak, szintetikus fiókokkal,
  tranzakció végén rollbackkel. A helyi Node tesztek külön futtathatók.

### Elkülönített kezelőfelület-demó (csak a preview ágon)
A `vite build --mode demo` a helyi, memóriában futó mintaadat-adaptert használja.
Sem hitelesítő adatot, sem éles API-hívást nem végez. A munkamenet és
módosítások újratöltéskor elvesznek. Ez kezelőfelületi próba, nem valódi
hitelesítés vagy RLS-biztonsági teszt. Normál build esetén a Supabase-integráció
változatlanul megmarad. A preview ágat nem szabad éles telepítésre használni.

### Tartós demó
A persistent-demo előnézet ugyanazokat a szimulált tesztszerepeket használja,
de a mintaadatokat a kizárólag tulajdonosi hozzáférésű Site saját D1
adatbázisa menti. Külön tesztarchitektúra, nem éles Supabase-hitelesítés.
A böngésző nem tárol valódi jelszavakat. A tárolási API a Site hitelesített
felhasználói azonosítójához köti a mentett állapotot, és verzióellenőrzéssel
akadályozza meg a párhuzamos átírást.
