# Quiz wiedzy o kulturze wołoskiej

To jest gotowa strona/aplikacja do quizu „Jak dobrze znasz kulturę wołoską?” z rankingiem i panelem prowadzącego.

Aplikacja ma:
- stronę uczestnika z quizem na telefonie,
- 20 pytań wyłącznie o kulturę wołoską i pasterstwo karpackie,
- ranking wyników,
- podium: 1., 2. i 3. miejsce,
- panel prowadzącego,
- eksport wyników do CSV,
- logotypy organizatorów i partnerów,
- wymaganą regułkę o finansowaniu,
- grafikę w klimacie karpackim/wołoskim, inną niż grafika z plakatu.

## 1. Co jest potrzebne

Na komputerze prowadzącego musi być zainstalowany Node.js.
Najprościej zainstalować wersję LTS ze strony nodejs.org.

Nie trzeba instalować żadnych dodatkowych bibliotek. Aplikacja działa na czystym Node.js.

## 2. Uruchomienie na Windowsie

1. Rozpakuj folder `quiz_kultura_woloska`.
2. Kliknij dwa razy plik `uruchom_quiz.bat`.
3. Nie zamykaj czarnego okienka, które się otworzy.
4. W przeglądarce na komputerze otwórz:
   - strona quizu: `http://localhost:3000`
   - panel prowadzącego: `http://localhost:3000/admin.html`

## 3. Uruchomienie ręczne

W folderze aplikacji wpisz:

```bash
node server.js
```

## 4. Jak udostępnić uczestnikom

Uczestnicy muszą mieć dostęp do tej samej uruchomionej strony. Są dwie praktyczne opcje:

### Opcja A: lokalnie przez wspólne Wi-Fi

Komputer prowadzącego i telefony uczestników muszą być w tej samej sieci Wi-Fi.
Uczestnikom należy podać adres IP komputera, np.:

`http://192.168.1.23:3000`

### Opcja B: hosting internetowy

Jeżeli strona ma działać bez wspólnego Wi-Fi, trzeba ją umieścić na hostingu obsługującym Node.js, np. Render, Railway, Fly.io albo serwer VPS.
Wtedy każdy uczestnik wchodzi w zwykły link przez własny internet w telefonie.

## 5. Panel prowadzącego

Panel prowadzącego znajduje się pod adresem:

`/admin.html`

Domyślny PIN administratora do eksportu i czyszczenia wyników:

`mops2026`

## 6. Źródła merytoryczne pytań

Pytania opracowano na podstawie ogólnodostępnych materiałów edukacyjnych dotyczących Szlaku Kultury Wołoskiej, dziedzictwa pasterskiego Karpat, transhumancji oraz tradycyjnych produktów pasterskich.
