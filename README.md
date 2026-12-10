# Įrangos nuoma su užstatu

`EquipmentRental` valdo įrangos rezervacijas, nuomos mokestį ir užstatą. Skirtingai nuo bazinio prekybos modelio, įranga grąžinama ir nuomojama pakartotinai, o užstatas paskirstomas pagal grąžinimo patikrą arba arbitro sprendimą. Viena sutartis palaiko kelių savininkų įrangą ir nepriklausomas nuomas. React DApp leidžia skaityti duomenis ir atlikti veiksmus per MetaMask.

## Dalyviai

| Dalyvis | Teisės |
| --- | --- |
| Savininkas | Skelbia įrangą, patvirtina ar atšaukia rezervaciją, tikrina grąžinimą, siūlo išskaitą ir atsiima savo lėšas. |
| Nuomininkas | Rezervuoja ir sumoka, atšaukia rezervaciją iki gavimo, patvirtina gavimą, praneša apie grąžinimą, priima arba užginčija išskaitą ir atsiima savo lėšas. |
| Arbitras | Ginčo atveju paskirsto užstatą; negali skelbti ar nuomotis įrangos arba skirti lėšų sau. |

Savininką ir nuomininką nustato jų transakcijų `msg.sender`, bendras arbitras nustatomas diegiant. Teises tikrina sutartis; savininkas negali nuomotis savo įrangos.

## Pagrindinis scenarijus

![Nuomos su ginču sekų diagrama](docs/main-scenario.svg)

[Diagramos šaltinis](docs/main-scenario.drawio).

1. Savininkas paskelbia įrangą ir sąlygas. Nuomininkas rezervuoja, sumokėdamas mokestį bei užstatą (`Reserved`).
2. Savininkas patvirtina rezervaciją (`Accepted`) ir perduoda įrangą. Nuomininkas patvirtina gavimą (`Active`); mokestis tampa atsiimtinas savininkui.
3. Nuomininkas grąžina įrangą ir praneša sutartyje (`ReturnRequested`). Savininkas pasiūlo išskaitą (`DeductionProposed`), nuomininkas ją užginčija (`Disputed`).
4. Arbitras paskirsto užstatą savininkui ir nuomininkui, nuoma baigiama (`Completed`). Abu atskirai atsiima priskirtas lėšas.

## Taisyklės, alternatyvos ir ribos

Vienas `itemId` gali turėti tik vieną nebaigtą nuomą, įskaitant patikrą ar ginčą. Nauja rezervacija sukuria naują `rentalId`, ankstesnė istorija išlieka. Užbaigus ar atšaukus nuomą atlaisvinama jos įranga; neatsiimti likučiai netrukdo rezervuoti iš naujo.

Sutartis tikrina dalyvį, būseną, terminą ir duomenis; neleistini ar pakartotiniai veiksmai atmetami nekeičiant apskaitos. Įrangos aprašas netuščias, sumos ir trukmės teigiamos, paskelbtos sąlygos nekeičiamos. Tik rezervacija priima ETH: tiksliai mokestį ir užstatą, skaičiuojamus sveikaisiais wei. Duomenys skaitomi per `getItem()`, `getRental()` ir `withdrawalBalances()`, būsenų pokyčiai registruojami įvykiais.

| Atvejis | Baigtis ir lėšos |
| --- | --- |
| Savininkas arba nuomininkas atšaukia iki gavimo patvirtinimo | `Cancelled`; visas mokėjimas priskiriamas nuomininkui. |
| Rezervacija nepatvirtinta arba įranga neatsiimta iki termino | Bet kuri nuomos šalis užbaigia rezervaciją; `Cancelled`, visas mokėjimas nuomininkui. |
| Savininkas laiku patvirtina grąžinimą be žalos | `Completed`; visas užstatas nuomininkui. |
| Nuomininkas laiku priima išskaitą | `Completed`; išskaita savininkui, užstato likutis nuomininkui. |
| Savininkas nepatikrina grąžinimo iki termino | Bet kuri nuomos šalis užbaigia nuomą; visas užstatas nuomininkui. |
| Nuomininkas neatsako į išskaitą iki termino | Bet kuri nuomos šalis užbaigia nuomą pagal pasiūlytą išskaitą. |
| Apie grąžinimą nepranešta iki termino | Tik savininkas gali užbaigti nuomą ir prisiskirti visą užstatą; pavėluotas pranešimas atmetamas. |

Po gavimo patvirtinimo nuomos mokestis lieka savininkui. Išskaita turi būti `(0, užstatas]`, arbitro savininkui skiriama dalis – `[0, užstatas]`; likutis priklauso nuomininkui. `withdraw()` perveda tik siuntėjo bendrą likutį, prieš pervedimą jį nunulinęs, todėl tas pats likutis neišmokamas dukart. Nepavykęs pervedimas atšaukia veiksmą.

Terminai skaičiuojami sekundėmis pagal `block.timestamp`: įprasti atsakymai leidžiami iki termino (`<`), termino pabaigos veiksmai – nuo jo (`>=`). **Terminai transakcijų automatiškai nesukuria**: savininkas arba nuomininkas turi iškviesti atitinkamą veiksmą. Niekam neveikiant įranga ir lėšos lieka užblokuotos.

Sutartis nepatikrina fizinio perdavimo, grąžinimo ar žalos; remiasi dalyvių patvirtinimais. Ginčo teisingumas priklauso nuo arbitro, o jam neveikiant užstatas ir įranga lieka užblokuoti: pakaitinio arbitro ar sprendimo termino nėra. Kompensaciją riboja užstatas. Duomenys vieši, todėl aprašuose nereikia saugoti asmens duomenų.

## Paleidimas

Reikia Node.js **24.23.0** (`.nvmrc`) ir MetaMask plėtinio. Naudojama Hardhat 3.24.0, Solidity 0.8.28, ethers.js 6.17.0, TypeScript 6.0.3, React 19.3.1 ir Vite 8.4.2. Priklausomybės užfiksuotos `package-lock.json`. Projekto šaknyje įdiekite priklausomybes ir atlikite patikras:

```sh
npm ci
npm run typecheck
npm run compile
npm test
npm run build
```

Pirmajam diegimui ir kompiliatoriaus atsisiuntimui reikia interneto. Jei PowerShell blokuoja `npm.ps1`, naudokite `npm.cmd`. Testai patys įdiegia sutartį laikiname tinkle; atskiro mazgo jiems nereikia.

Viename terminale paleiskite vietinį mazgą ir palikite jį veikiantį:

```sh
npm run node
```

Kitame terminale įdiekite sutartį, tada paleiskite sąsają:

```sh
npm run deploy -- --network localhost
npm run dev
```

DApp adresas paprastai `http://127.0.0.1:5173`. Diegimo skriptas išveda dalyvių adresus ir įrašo tinklo ID, sutarties adresą bei ABI į `frontend/public/deployment.json`, kurį nuskaito DApp.

Pradinė įranga: `Camera` (`itemId = 1`), mokestis **0,01 ETH**, užstatas **0,1 ETH**, rezervacija **0,11 ETH**, nuomos trukmė 24 valandos, atsakymo etapai po 1 valandą.

### MetaMask ir demonstracija

1. Pridėkite tinklą „Hardhat Local“: RPC `http://127.0.0.1:8545`, `chain ID` **31337**, valiuta `ETH`.
2. Iš mazgo terminalo importuokite paskyras: **0 – savininkas**, **1 – nuomininkas**, **2 – arbitras**. Paskyra 3 tinka pašalinio dalyvio patikrai. Tai viešai žinomi bandomieji raktai, skirti tik vietiniam tinklui.
3. DApp paspauskite „Prijungti piniginę“. Keisdami paskyras MetaMask atlikite pagrindinį scenarijų; kiekvieną transakciją patvirtinkite piniginėje.
4. Pavyzdžiui, savininkas siūlo `0.04` ETH išskaitą, nuomininkas užginčija, arbitras skiria savininkui `0.02` ETH. Savininkas atsiima 0,03 ETH su nuomos mokesčiu, nuomininkas – 0,08 ETH. Tinklo mokesčiai mokami atskirai.

Skiltyje „Įranga“ galima paskelbti papildomą įrangą: įvesti aprašą, mokestį ir užstatą ETH bei trukmę sekundėmis. ETH įvestyse naudokite tašką. „Nuomos ir istorija“ rodo prijungtos paskyros nuomas, arbitrui – visas; „Mano lėšos“ leidžia atsiimti likutį. Sąsaja atnaujina veiksmus pakeitus paskyrą, rodo netinkamą tinklą, transakcijos laukimą, rezultatą ir klaidas.

Norėdami pradėti nuo pradinės būsenos, sustabdykite mazgą (`Ctrl+C`), pakartokite mazgo paleidimą bei diegimą ir atnaujinkite DApp puslapį.

## GUI ir sutarties funkcijos

Nuomos veiksmai gauna `rentalId`, rezervacija – `itemId`; sutarties sumos nurodomos wei.

| Sąsajos veiksmas | Funkcija |
| --- | --- |
| Paskelbti įrangą | `addItem(description, rentalFee, deposit, rentalDuration)` |
| Rezervuoti ir sumokėti | `reserve(itemId)` su mokesčiu ir užstatu |
| Patvirtinti rezervaciją / gavimą | `acceptReservation(rentalId)` / `confirmCollection(rentalId)` |
| Atšaukti / užbaigti pasibaigusią rezervaciją | `cancelReservation(rentalId)` / `expireReservation(rentalId)` |
| Pranešti apie grąžinimą / prisiskirti užstatą dėl vėlavimo | `reportEquipmentReturned(rentalId)` / `claimOverdueDeposit(rentalId)` |
| Patvirtinti grąžinimą / siūlyti išskaitą | `approveReturn(rentalId)` / `proposeDeduction(rentalId, amount)` |
| Priimti / užginčyti išskaitą | `acceptDeduction(rentalId)` / `disputeDeduction(rentalId)` |
| Užbaigti nepatikrintą grąžinimą / neatsakytą išskaitą | `finalizeUnreviewedReturn(rentalId)` / `finalizeUnansweredDeduction(rentalId)` |
| Išspręsti ginčą | `resolveDispute(rentalId, ownerAmount)` |
| Atsiimti lėšas | `withdraw()` |

## Testavimo rezultatai

Su Node.js **24.23.0** ir npm **11.6.2** paleista `npm test`: **31 testas sėkmingas**, nesėkmingų nėra, komandos išėjimo kodas `0`. Testai vykdomi vietiniame Hardhat tinkle. Toliau nurodytas pradinis 21 testo rinkinys; papildomų 10 testų rezultatai pateikti DI peržiūros palyginime.

| Testų grupė | Kiekis | Kas tikrinama |
| --- | --- | --- |
| Įranga ir rezervacija | 5 | Skelbimas, tikslus mokėjimas, netinkami duomenys, dalyvių teisės ir veiksmų tvarka. |
| Rezervacijos atšaukimas | 3 | Atšaukimas iki gavimo, visas grąžinimas ir neleistinų veiksmų atmetimas. |
| Grąžinimas ir išskaitos | 3 | Grąžinimas be žalos, sutarta išskaita, netinkamos sumos ir teisės. |
| Ginčas ir arbitražas | 2 | Visa ginčo eiga, užstato paskirstymas ir pakartotinės išmokos atmetimas. |
| Terminai | 5 | Nepatvirtinta ar neatsiimta rezervacija, vėlavimas, nepatikrintas grąžinimas ir neatsakyta išskaita. |
| Lėšos ir pakartotinės nuomos | 3 | Mokesčio atsiėmimas, nepriklausomos nuomos, istorija ir pasenusių nuomos ID atmetimas. |

Atmetimo patikrose lyginama sutarties būsena ir lėšų apskaita. Terminų testuose tikrinamas elgesys prieš terminą ir tiksliai ties juo, valdant vietinio tinklo blokų laiką.

Toliau pateiktas ankstesnės 21 testo CLI išvesties vaizdas; [ankstesnė tekstinė išvestis](docs/contract-tests.txt).
![CLI išvestis: 21 sutarties testas sėkmingas](docs/contract-tests.png)

TypeScript patikros, kompiliacija ir sąsajos kūrimas taip pat sėkmingi, visų komandų išėjimo kodas `0`.

### DI peržiūra ir palyginimas

Per `v0.3` peržiūrą patikrintos sutarties teisės bei lėšų apskaita ir testų aprėptis. Pridėta 10 testų: netinkami konstruktoriaus argumentai, arbitro draudimas skelbti įrangą, terminų užbaigimo teisės bei būsenos, nesėkmingas ETH atsiėmimas su pakartojimu ir kraštiniai arbitro užstato paskirstymai.

| Tie patys bandymai ir pradinės sąlygos | Išsaugota v0.2 | v0.3 kandidatas |
| --- | --- | --- |
| Pradiniai testai | 21/21 | 21/21 |
| Nauji peržiūros testai | 10/10 | 10/10 |
| Visas rinkinys | 31/31 | 31/31 |

Pagerėjo testų aprėptis. Sutarties klaidos nenustatytos, todėl `EquipmentRental`, ABI ir DApp nepakeisti; sutarties elgesio pagerėjimas neteigiamas.

Automatinio ginčo užbaigimo atsisakyta, nes jie keistų verslo taisykles. Papildomų terminų ribų testų atsisakyta, nes šiuos atvejus jau tikrina esami testai.

### MetaMask patikra

Atliktos automatinės naršyklės patikros su tikru **MetaMask 13.60.0** plėtiniu ir vietiniu Hardhat tinklu (`chain ID` 31337). Proceso transakcijos inicijuotos DApp mygtukais ir patvirtintos piniginėje.

| Atvejis | Stebėtas rezultatas |
| --- | --- |
| Ginčas, arbitražas ir lėšų atsiėmimas | Nuoma `Completed`; savininkas atsiėmė 0,03 ETH su nuomos mokesčiu, nuomininkas – 0,08 ETH. Sutarties balansas grįžo į nulį. |
| Rezervacijos atšaukimas | Savininkui atšaukus `Reserved` ir nuomininkui atšaukus `Accepted`, nuoma tapo `Cancelled`; abiem atvejais nuomininkas atsiėmė visus 0,11 ETH. |
| Atmetimas piniginėje ir pakartojimas | Atmetus rezervaciją parodyta klaida, sutarties duomenys ir apskaita nepasikeitė. Pakartotas prašymas sėkmingai sukūrė rezervaciją. |
| Paskyros keitimas | Atsinaujino aktyvus adresas, vaidmeniui leidžiami veiksmai ir atsiimtinos lėšos. |
| Netinkamas tinklas | Pasirinkus `chain ID` 1 parodytas perspėjimas, rezervavimas negalimas. Grįžus į 31337, rezervavimas vėl tapo galimas. |

Tikro MetaMask patikros ekranvaizdžiai:

**Rezervacijos patvirtinimas MetaMask**

![MetaMask rezervacijos patvirtinimo langas](docs/metamask-transaction-confirmation.png)

**Užstato paskirstymas**

![Užstato paskirstymas po arbitro sprendimo](docs/metamask-settlement-desktop.png)

**Atmetimas piniginėje**

![DApp pranešimas atmetus transakciją piniginėje](docs/metamask-transaction-rejected.png)

## Sąsajos vaizdai

Vaizdai užfiksuoti su imituotu piniginės teikėju.

**Įrangos katalogas**

![Įrangos katalogas](docs/interface-equipment-desktop.png)

**Rezervacija**

![Rezervacija](docs/interface-reservation-desktop.png)

**Arbitro sprendimas telefone**

![Arbitro sprendimas telefone](docs/interface-arbitration-mobile.png)

## Techniniai šaltiniai

Piniginės užklausos ir įvykiai remiasi [EIP-1193 specifikacija](https://github.com/ethereum/EIPs/blob/master/EIPS/eip-1193.md), sąveika su sutartimi – [ethers v6 dokumentacija](https://docs.ethers.org/v6/single-page/).

## DI pagalba

Codex su GPT-6.1-Sol modeliu naudotas kaip pagalbinis įrankis atliekant pradinį projekto paruošimą, rengiant ir redaguojant `README.md` dokumentaciją, pertvarkant DApp naudotojo sąsają ir rašant automatinius testus. DI pagalba naudotasi ir iki `v0.3` peržiūros.
