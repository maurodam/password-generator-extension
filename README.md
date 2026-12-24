# Generatore di password 2.0

Estensione Manifest V3 per Chrome 127+ e browser basati su Chromium compatibili, incluso Brave. Interfaccia italiana o inglese secondo la lingua del browser, con tema di sistema.

![Password casuale di 16 caratteri in tema chiaro](docs/custom.png)
![Frase di sei parole italiane in tema scuro](docs/phrase.png)

## Installazione

Apri `brave://extensions` o `chrome://extensions`, attiva **Modalità sviluppatore** e scegli **Carica estensione non pacchettizzata**. Seleziona solo la cartella `extension`, che contiene già CSS e dizionari. Per aggiornare un'installazione locale premi **Ricarica** sulla scheda dell'estensione e controlla i nuovi permessi.

Apri il popup dall'icona, con **Alt+Shift+G** (Opzione+Maiusc+G su Mac, se disponibile) o dal menu contestuale di un campo modificabile. **Alt+R** rigenera il risultato nel popup. Se la combinazione di apertura è occupata, configurala nella pagina delle scorciatoie delle estensioni.

## Formati

- **Casuale** genera da 4 a 128 caratteri, includendo tutte le categorie selezionate. Il valore iniziale è 16. Le opzioni avanzate consentono di escludere `0O1lI` e scegliere i simboli ASCII. I duplicati vengono ignorati.
- **Apple** genera tre blocchi di sei caratteri separati da trattini, con una maiuscola e una cifra in totale.
- **Frase** estrae da 4 a 10 parole indipendenti, con possibili ripetizioni, da un elenco italiano o inglese di 2.048 parole. Puoi cambiare il separatore, usare iniziali maiuscole e aggiungere due cifre casuali.
- **PIN** genera da 4 a 12 cifre, inclusi eventuali zeri iniziali.

La stima in bit è il logaritmo in base due del numero di risultati ammessi, arrotondato per difetto. Tiene conto delle categorie obbligatorie e delle posizioni casuali. Separatori fissi e maiuscole prevedibili non aggiungono entropia. Le fasce indicative cambiano a 40, 64 e 80 bit. Non stimano il tempo necessario per violare un account.

## Dati e permessi

La generazione usa Web Crypto nel popup. Non ci sono richieste di rete né cronologia. Il permesso `storage` serve a salvare localmente le preferenze, compresa la scelta di mascherare il risultato. `contextMenus` aggiunge il comando che apre il popup senza leggere o compilare il campo. `clipboardWrite` consente di copiare su richiesta. Il risultato copiato può rimanere negli appunti del sistema anche dopo la chiusura del popup.

## Sviluppo

Con Node.js 20.19 o successivo esegui `npm ci`, `npm run build` per ricompilare il CSS e `npm test` per i test unitari. `npm run test:browser` usa Playwright con Brave su macOS in un profilo temporaneo e simula gli appunti. Puoi specificare un altro eseguibile Chromium compatibile con le estensioni tramite `BROWSER_PATH`, oppure usare `TEST_LANG=en` per simulare il catalogo inglese nel popup.

I dizionari BIP39 sono copie dei moduli italian.js ed english.js di @scure/bip39 2.5.0, con licenza MIT in `extension/words/LICENSE`. Aggiornare insieme file e licenza se si aggiorna la dipendenza.
