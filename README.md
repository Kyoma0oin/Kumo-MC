# Kumo MC

Gestore locale per server Minecraft Java Edition su Windows x64, con un telecomando Android facoltativo. Interfaccia in italiano, mondi indipendenti e nessun servizio cloud da configurare.

**[Scarica Kumo per Windows](https://github.com/Kyoma0oin/Kumo-MC/releases/latest/download/Kumo.exe)** · **[Scarica Kumo Remote per Android](https://github.com/Kyoma0oin/Kumo-MC/releases/latest/download/Kumo-Remote.apk)** · [Release e checksum](https://github.com/Kyoma0oin/Kumo-MC/releases/latest)

## Primo mondo

1. Apri **Kumo.exe** su Windows 10 o 11 x64. Include Node.js e apre una finestra di Edge o Chrome. Il file Windows non ha una firma Authenticode. Verifica l'hash prima di aprirlo.
2. Usa il profilo iniziale **Baia di Luna** oppure scegli **Nuovo mondo**. Seleziona versione, software, RAM, modalità, seed, bioma e porta. I mondi possono funzionare contemporaneamente su porte diverse, entro le risorse del PC.
3. Premi **Avvia server**, leggi e accetta l'[EULA Minecraft](https://aka.ms/MinecraftEULA) se sei d'accordo. Kumo scarica il software richiesto dalle fonti ufficiali. Il primo avvio può richiedere diversi minuti. Segui **Console**.
4. Attendi **Online**. L'app Windows invia una notifica e può riprodurre il suono di sistema. Se necessario, controlla il volume e le notifiche Windows. Il grafico mostra CPU e RAM totali del PC.
5. Con il gioco chiuso scegli **Gioca**. Puoi registrare nome e indirizzo in `.minecraft/servers.dat` prima di aprire il launcher rilevato. Viene creata una copia del file esistente. Kumo non gestisce password, account o profili del launcher. Se il profilo usa una cartella diversa, scegli **Multigiocatore → Aggiungi server** e inserisci `127.0.0.1:25565` o la porta configurata.
6. Usa **Arresta server** e attendi **Spento** prima di uscire. La X chiude solo la finestra. Per riaprirla fai doppio clic sull'icona nella barra di sistema o su Kumo.exe. Per terminare il gestore usa **Esci**.

### Versioni e Java

Il selettore carica dal [catalogo Mojang](https://piston-meta.mojang.com/mc/game/version_manifest_v2.json) le versioni stabili a partire da 1.18. Senza connessione mostra un elenco ridotto. Il primo download richiede Internet. Sono disponibili Vanilla, [Fabric](https://fabricmc.net/use/server/), [Forge](https://files.minecraftforge.net/) e [NeoForge](https://neoforged.net/), se esiste un installer per la versione scelta. Puoi lasciare vuota la versione del loader.

| Minecraft | Java consigliato |
| --- | --- |
| 1.18 – 1.20.4 | 17 |
| 1.20.5 – 1.21.11 | 21 |
| 26.x | 25 |

Kumo cerca i runtime di Minecraft, JAVA_HOME e le installazioni più comuni. Se manca Java, installa [Temurin x64](https://adoptium.net/temurin/releases/) e riapri Kumo. Alcuni loader e mod richiedono esattamente una versione di Java. Il server e i giocatori devono usare la stessa versione di gioco e le mod richieste.

### Rete locale

Il server di gioco parte su `127.0.0.1`. Per invitare un'altra persona ferma il server, attiva **Impostazioni → Rete e giocatori → Apri in rete**, salva e riavvia. L'altro giocatore usa l'IPv4 del PC host e la porta mostrati in Panoramica. Se hai più schede di rete scegli l'IP della rete condivisa. Il server di gioco ascolta su tutte le interfacce quando la rete è attiva. Consenti il traffico solo su una rete fidata e limita l'accesso tramite firewall. Kumo non configura il router. Per giocare da reti diverse serve una connessione privata adeguata.

La verifica account Microsoft è attiva per impostazione iniziale. La disattivazione imposta `online-mode=false` e disattiva il profilo sicuro. Può servire per profili offline, incluso TLauncher. **Chiunque abbia accesso può impersonare un altro nome, anche un operatore**. La lista consentiti da sola non risolve il problema. Usa la modalità offline solo con persone fidate, senza esporre la porta a Internet. Cambiare modalità può cambiare UUID, inventari e permessi.

### Mod e mondi esistenti

- **Contenuti → Esplora** filtra il catalogo [Modrinth](https://docs.modrinth.com/api/operations/searchprojects/) per versione e, nel caso delle mod, loader. I progetti solo client vanno installati nel gioco. Controlla le dipendenze richieste e aggiungile separatamente.
- [CurseForge](https://docs.curseforge.com/rest-api/) consente la ricerca e i download integrati con una propria chiave API. Inseriscila nel pulsante **Chiave CurseForge**. Resta in memoria per la sessione. Senza chiave, apri la ricerca sul sito e importa i file autorizzati. Altri collegamenti portano a Planet Minecraft, Minecraft Maps e MCPEDL.
- Sono supportati mod JAR, datapack ZIP di Java, mappe ZIP con `level.dat`, texture e pacchetti risorse. Un pacchetto da catalogo può essere proposto ai giocatori tramite HTTPS. Per un archivio locale usa **Installati → Copia nel client** oppure fornisci un URL HTTPS in Impostazioni. Gli add-on Bedrock richiedono Bedrock e non sono eseguibili su Java.
- Per i modpack usa un mondo nuovo con versione e loader corrispondenti. Sono previsti ZIP per server con cartella mods, [file .mrpack](https://support.modrinth.com/en/articles/8802351-modrinth-modpack-format-mrpack) con download Modrinth e manifest CurseForge con chiave. Non tutti i pack sono automatizzabili. Verifica mod solo client, dipendenze e istruzioni degli autori. Il limite di importazione è 1 GB per archivio e 4 GB estratti. Le mod possono eseguire codice sul PC. Usa solo file affidabili.
- Scegli seed e tipo di terreno prima di generare la mappa. Il bioma singolo usa un datapack. Alcune combinazioni dipendono dalla versione. Seleziona solo biomi già disponibili nella tua versione. Le regole di gioco gestite da Kumo vengono riapplicate a ogni avvio.
- Per cambiare versione, loader o mappa, ferma prima il server. Kumo crea un backup prima di sostituire una mappa, installare un modpack o cambiare versione o loader di un mondo generato. Evita il downgrade dei salvataggi.

### Dati e backup

Tutti i dati sono in `%LOCALAPPDATA%\Kumo\Dati`. I mondi sono in `mondi\<id>`, le copie ZIP in `backup\<id>` e i mondi archiviati in `archivio\<id>`. Per un ripristino manuale crea un mondo con le stesse impostazioni, apri la sua cartella da Kumo, ferma il server e copia i contenuti del backup. `profilo.json` documenta le impostazioni. Conserva una copia separata dei dati importanti.

### Android

Installa l'APK su Android 8 o successivo. In Kumo sul PC apri **App Android**, seleziona l'indirizzo della rete privata e premi **Attiva collegamento**. Nel telefono inserisci IP, impronta di 16 caratteri e codice monouso. Il codice dura cinque minuti. L'API usa HTTPS con verifica dell'impronta sulla porta 17436. La GUI amministrativa resta su 127.0.0.1, porta 17435. Non pubblicare queste porte su Internet.

Il telefono permette di selezionare un mondo, avviare e fermare il server, leggere i messaggi recenti e inviare testo in chat. Per revocare l'accesso scegli **Disattiva** sul PC. Dopo aver riavviato il gestore devi abbinare di nuovo il telefono. Il PC resta l'host e deve rimanere acceso.

### Temi

Miku, Natsuki, Teto, Neru, Femme Soul e Classico cambiano colori, forme e controlli. Android segue il tema selezionato sul PC. L'edizione pubblica usa il simbolo Kumo. Per aggiungere un banner personale usa **Aspetto → Scegli immagine**. I banner personalizzati del browser restano sul PC. Il codice e i pacchetti pubblici non contengono illustrazioni di terzi.

## Sviluppo su Windows

Usa Node.js 24 x64. Dalla cartella del repository esegui

```powershell
npm.cmd ci --ignore-scripts
npm.cmd test
npm.cmd start
```

Apri nel browser l'indirizzo di sessione stampato in console e tienilo privato. La modalità sorgente non include il componente Windows per l'area di notifica.

Per produrre l'EXE esegui `.\build-windows.ps1` con Windows PowerShell e .NET Framework 4.8. Viene incluso il runtime Node corrente. Se cambi versione allinea anche il file delle licenze di Node. Per l'APK usa JDK 17, Android SDK Platform 35 e Build Tools 35.0.0, imposta ANDROID_HOME e avvia `.\build-android.ps1`. Il primo build Android crea una chiave locale in `.signing`. Mantienila privata e conservala per gli aggiornamenti. I pacchetti finiscono in `dist`.

Progetto indipendente, non ufficiale e non affiliato a Mojang o Microsoft. Il server Minecraft, il gioco e le mod non sono inclusi. Le licenze delle librerie, dei font, di Lucide e di Node sono nei rispettivi pacchetti, in Terze-parti.txt e Node-LICENSE.txt.

