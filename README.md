# Kumo MC

Gestore locale per server Minecraft Java Edition su Windows x64, con interfaccia in italiano e telecomando Android facoltativo. Dalla versione 1.1 puoi invitare amici da altre reti con Playit e controllare il PC da Android tramite Tailscale, senza aprire porte sul router. Entrambe le funzioni sono facoltative e disattivate al primo avvio.

**[Scarica Kumo per Windows](https://github.com/Kyoma0oin/Kumo-MC/releases/latest/download/Kumo.exe)** · **[Scarica Kumo Remote per Android](https://github.com/Kyoma0oin/Kumo-MC/releases/latest/download/Kumo-Remote.apk)** · [Release e checksum](https://github.com/Kyoma0oin/Kumo-MC/releases/latest)

**Aggiornamento dalla 1.0** · Arresta i mondi, scegli **Esci da Kumo**, conserva una copia dei salvataggi e avvia il nuovo EXE. L'APK si installa sopra la versione precedente. Per gestire il PC da fuori casa crea un nuovo abbinamento con l'indirizzo Tailscale.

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

## Giocare da reti diverse, anche in 4G e 5G

1. Lascia **Apri in rete** disattivato se usi solo Playit. Mantieni la verifica degli account attiva. Per limitare l'ingresso agli amici abilita la lista consentiti e aggiungi i loro nomi in **Giocatori**.
2. Sul PC vai in **Internet → Collega Playit → Continua**. Al primo uso Kumo scarica il [client Windows di Playit 2.1.1](https://github.com/playit-cloud/playit-agent/releases/tag/v2.1.1) e ne verifica l'impronta SHA-256. Apri **Apri Playit e autorizza**, accedi al tuo account Playit e conferma l'associazione di un agente dedicato. Il link è personale e scade dopo cinque minuti.
3. Torna in Kumo, avvia il mondo e attendi **Online**. In **Internet** premi **Rendi server accessibile online** e conferma. Kumo prova a creare il tunnel Minecraft Java. Il traffico di gioco passa attraverso [Playit](https://playit.gg/). Si applicano le [condizioni](https://playit.gg/terms/) e l'[informativa privacy](https://playit.gg/privacy-policy/) del servizio.
4. Quando compare l'indirizzo pubblico premi **Copia invito con versione**. Gli amici incollano solo l'indirizzo, inclusa l'eventuale porta, in **Minecraft Java → Multigiocatore → Aggiungi server**. Devono usare la versione e le mod compatibili. Per giocare bastano Minecraft Java e una rete che consenta il traffico di gioco. Gli amici possono usare un altro Wi-Fi o un hotspot mobile senza installare Kumo, Playit o Tailscale. L'app Minecraft Bedrock per Android non è un client Java.
5. **Chiudi condivisione** disconnette chi è entrato tramite Playit. Arrestando il mondo si chiude anche il collegamento. Kumo condivide un solo mondo alla volta e può riutilizzare lo stesso indirizzo per mondi diversi. Chi conosce un vecchio invito può provare a rientrare. Per revocare l'indirizzo elimina il tunnel anche dalla [dashboard Playit](https://playit.gg/account/tunnels).

**Il PC che avvia il server deve restare acceso**, con Kumo in esecuzione e Internet attivo. Questo PC usa RAM, disco, CPU e banda per il mondo. Se un amico scarica Kumo e crea un suo server, quel server usa le risorse del suo PC. La qualità della connessione dipende anche dalla rete mobile e da Playit. Reti aziendali, pubbliche o filtrate possono bloccare le connessioni.

### Se Playit non assegna un indirizzo

Verifica l'email, lo stato dell'account e i limiti dei tunnel su Playit. In **Internet → Collegamento Playit** puoi scollegare l'agente locale e scegliere **Associazione manuale**. Autorizza un nuovo agente dedicato e avvia la condivisione. Quando richiesto crea nella dashboard un solo tunnel **Minecraft Java** globale, protocollo TCP, destinazione `127.0.0.1:17437` e protocollo PROXY disattivato. Lascia Kumo aperto durante la configurazione. Il programma inoltra i dati al mondo scelto anche se la porta di gioco cambia.

Non aggiungere altri tunnel a questo agente. Non inoltrare le porte di amministrazione `17435` o `17436`. Il client Playit viene avviato solo durante la condivisione e resta separato da altre installazioni. Il server vede l'indirizzo del relay locale per i giocatori remoti. Usa la lista consentiti e i nomi degli account verificati per gestire gli accessi, evitando i ban per IP.

### Rete locale

Il server di gioco parte su `127.0.0.1`. Per invitare un'altra persona sulla stessa rete senza Playit ferma il server, attiva **Impostazioni → Rete e giocatori → Apri in rete**, salva e riavvia. L'altro giocatore usa l'IPv4 del PC host e la porta mostrati in Panoramica. Se hai più schede di rete scegli l'IP della rete condivisa. Il server di gioco ascolta su tutte le interfacce quando la rete è attiva. Consenti il traffico solo su una rete fidata e limita l'accesso tramite firewall. Kumo non configura il router.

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

## Android da casa e fuori casa

**Kumo Remote** è un telecomando per il server Windows. Installa l'APK su Android 8 o successivo. Puoi scegliere un mondo, avviarlo o arrestarlo, vedere i giocatori, leggere gli ultimi messaggi della console, scrivere in chat e condividere l'invito con il menu Android.

1. Per il 4G, il 5G o un altro Wi-Fi installa Tailscale su [Windows](https://tailscale.com/download/windows) e [Android](https://tailscale.com/download/android). Connetti entrambi con lo stesso account e lascia attiva la VPN. L'[indirizzo privato Tailscale](https://tailscale.com/docs/concepts/tailscale-ip-addresses) resta stabile al cambio di rete.
2. Sul PC vai in **App Android → Fuori casa · 4G/5G → Rileva rete**. Se vuoi controllare il PC solo sul Wi-Fi di casa scegli **Solo rete locale** e l'IPv4 del PC, senza installare Tailscale.
3. Facoltativamente attiva **Ricorda il telefono** per ripristinare l'accesso al riavvio di Kumo con Tailscale. Se autorizzi **Permetti di gestire Playit dal telefono**, dopo aver collegato Playit sul PC potrai attivare e chiudere la condivisione dall'APK. L'avvio della condivisione dal telefono richiede la verifica account Minecraft attiva.
4. Premi **Attiva abbinamento**. Inserisci nell'APK l'IP, l'impronta di 16 caratteri e il codice monouso a sei cifre. Puoi anche usare **Copia dati privati** e **Incolla dati privati** se disponi di appunti condivisi. Il codice scade dopo cinque minuti o cinque tentativi. Non inviare questi dati agli amici.
5. Per bloccare il telefono premi **Revoca accesso** sul PC. Ogni nuovo abbinamento sostituisce il precedente. Per interrompere anche il gioco via Internet scegli **Chiudi condivisione**.

Il pannello PC usa solo `127.0.0.1:17435`. L'APK usa HTTPS con verifica dell'impronta sull'indirizzo privato selezionato, porta TCP `17436`. Se il collegamento fallisce controlla che Tailscale sia connesso su entrambi, che la rete privata consenta il collegamento e che il firewall del PC permetta il traffico del telefono sull'interfaccia selezionata. Non disattivare il firewall. Tieni privati i file `mobile.json`, `remote-device.json` e `playit/kumo.toml` nella cartella dati.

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

