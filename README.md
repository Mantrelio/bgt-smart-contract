# Įrangos nuoma su užstatu

`EquipmentRental` modelis skirtas **įrangos rezervacijoms, nuomos mokesčiui ir užstatui valdyti**. Skirtingai nuo bazinio prekybos scenarijaus, įranga grąžinama ir nuomojama pakartotinai, o užstatas paskirstomas pagal grąžinimo patikrą arba arbitro sprendimą. Viena sutartis valdo kelių savininkų įrangą ir nepriklausomas nuomas.

Vietinė React DApp leidžia per MetaMask paskelbti ir rezervuoti įrangą, atlikti nuomos veiksmus, spręsti ginčus ir atsiimti priskirtas lėšas. Vieną pradinį įrangos įrašą sukuria diegimo skriptas, kitus gali paskelbti dalyviai. Sąsaja skirta vietiniam Hardhat tinklui (`chain ID` 31337).

## Dalyviai ir teisės

| Dalyvis | Teisės ir ribos |
| --- | --- |
| **Savininkas** | Skelbia savo įrangą ir sąlygas, patvirtina ar atšaukia rezervaciją, tikrina grąžinimą, siūlo išskaitą ir atsiima jam priskirtas lėšas. Jei apie grąžinimą nepranešta laiku, pasiekus terminą gali prisiskirti visą užstatą. Negali nuomotis savo įrangos ar priimti išskaitos už nuomininką. |
| **Nuomininkas** | Rezervuoja ir sumoka, iki atsiėmimo gali atšaukti rezervaciją, patvirtina gavimą, praneša apie grąžinimą, priima arba užginčija išskaitą ir atsiima savo lėšas. Negali pats patvirtinti grąžinimo patikros. |
| **Arbitras** | Tik esant ginčui paskirsto užstatą tarp savininko ir nuomininko. Negali skelbti ar nuomotis įrangos, keisti nuomos mokesčio ar skirti lėšų sau. |

Registracijos nereikia: savininką ir nuomininką nustato atitinkamos transakcijos `msg.sender`. Teisės tikrinamos Solidity sutartyje pagal konkrečią nuomą; ta pati paskyra gali nuomoti savo įrangą ir nuomotis svetimą. Vienos nuomos dalyvių adresai turi būti skirtingi ir nenuliniai. Diegėjas papildomų teisių negauna, viešus duomenis gali skaityti visi.

## Pagrindinis scenarijus

![Nuomos su ginču sekų diagrama](docs/main-scenario.svg)

1. Savininkas paskelbia įrangą, nuomos mokestį, užstatą ir nuomos trukmę.
2. Nuomininkas rezervuoja įrangą ir sumoka nuomos mokestį bei užstatą į sutartį.
3. Savininkas patvirtina rezervaciją ir perduoda įrangą nuomininkui.
4. Nuomininkas patvirtina įrangos gavimą; savininkui tampa prieinamas nuomos mokestis.
5. Nuomininkas grąžina įrangą ir praneša apie grąžinimą sutartyje.
6. Savininkas patikrina įrangą ir pasiūlo iš užstato išskaičiuojamą sumą. Nuomininkas pasiūlymą užginčija.
7. Arbitras išsprendžia ginčą ir paskirsto užstatą savininkui bei nuomininkui; nuoma užbaigiama.
8. Savininkas ir nuomininkas atsiima jiems priskirtas lėšas.
9. Kol nuomininkas nepatvirtino įrangos gavimo, savininkas arba nuomininkas gali atšaukti rezervaciją; nuomininkui tampa prieinamas visas sumokėtas mokėjimas.

## Alternatyvūs scenarijai

| Scenarijus | Veiksmai ir baigtis |
| --- | --- |
| **Grąžinimas be žalos** | Nuomininkas praneša apie grąžinimą, savininkas iki patikros termino jį patvirtina. Nuoma baigiama (`Completed`), visas užstatas priskiriamas nuomininkui. |
| **Rezervacijos atšaukimas** | Iki gavimo patvirtinimo savininkas arba nuomininkas atšaukia rezervaciją (`Reserved` arba `Accepted` → `Cancelled`). Nuomininkui priskiriamas visas mokestis ir užstatas. |
| **Nepatvirtinta rezervacija arba neatsiimta įranga** | Pasibaigus patvirtinimo arba atsiėmimo terminui savininkas ar nuomininkas užbaigia rezervaciją. Baigtis tokia pati kaip atšaukus: `Cancelled` ir visas mokėjimas nuomininkui. |
| **Sutarta išskaita** | Savininkas po grąžinimo laiku pasiūlo išskaitą, nuomininkas iki atsakymo termino ją priima. Nuoma baigiama (`Completed`), savininkui priskiriama išskaita, nuomininkui – užstato likutis. |
| **Savininkas nepatikrina grąžinimo** | Pasibaigus patikros terminui bet kuri nuomos šalis užbaigia nuomą (`ReturnRequested` → `Completed`). Visas užstatas priskiriamas nuomininkui. |
| **Nuomininkas neatsako į išskaitą** | Pasibaigus atsakymo terminui bet kuri nuomos šalis per `finalizeUnansweredDeduction()` užbaigia nuomą (`DeductionProposed` → `Completed`). Taikoma siūloma išskaita: ji priskiriama savininkui, likęs užstatas – nuomininkui. Arbitro nereikia. |
| **Apie grąžinimą nepranešta laiku** | Pasiekus grąžinimo terminą savininkas per `claimOverdueDeposit()` užbaigia aktyvią nuomą (`Active` → `Completed`) ir prisiskiria visą užstatą be arbitro. Pavėluoti grąžinimo pranešimai atmetami. |
| **Neleistinas arba pakartotinis veiksmas** | Svetima paskyra, netinkama būsena, klaidinga mokėjimo suma ar pakartotinis užbaigimas lemia atmetimą. Nuomos duomenys ir lėšų apskaita nesikeičia. |

Visais užbaigimo ar atšaukimo atvejais atlaisvinama tik tos nuomos įranga. Priskirtas lėšas dalyviai atsiima atskirai per `withdraw()`; po gavimo patvirtinimo nuomos mokestis lieka savininkui.

## Taisyklės ir lėšos

- Vienas `itemId` reiškia vieną fizinį vienetą ir gali turėti **tik vieną nebaigtą nuomą**, įskaitant patikrą ar ginčą. Nauja rezervacija sukuria naują `rentalId`; istorija išlieka. Skirtingos įrangos nuomos nepriklausomos.
- Aprašas netuščias, mokestis, užstatas ir trukmės teigiami. **Įrangos sąlygos ir savininkas nekeičiami**; bendras arbitras ir etapų trukmės nustatomi diegiant ir taip pat nekeičiami.
- **Tik rezervacija priima ETH**: tiksliai pasirinktos įrangos mokestį ir užstatą, skaičiuojamus sveikaisiais wei. Įprasti tiesioginiai mokėjimai ir ETH prie kitų veiksmų atmetami.
- Nuomos veiksmai naudoja `rentalId`. Sutartis tikrina įrašo egzistavimą, jo ryšį su dabartine įrangos nuoma, **siuntėjo teises, būseną, terminą ir duomenis**. Pasenęs ID negali pakeisti naujos rezervacijos; atmestas veiksmas nekeičia būsenos ar apskaitos.
- Iki atsiėmimo atšaukus rezervaciją **grąžinamas visas mokėjimas**. Patvirtinus gavimą mokestis priklauso savininkui ir dėl vėlesnio ginčo negrąžinamas.
- Apie grąžinimą būtina pranešti iki `returnDeadline`. Nuo šio termino, jei nuoma vis dar `Active`, tik savininkas gali prisiskirti visą užstatą per `claimOverdueDeposit()`. Nuoma užbaigiama, lėšos atsiimamos per `withdraw()`.
- Siūloma išskaita turi būti didesnė už nulį ir neviršyti užstato; pasiūlymas dar nesuteikia lėšų. Nuomininkui priėmus pasiūlymą arba neatsakius iki termino, išskaita gali būti priskirta savininkui, likutis – nuomininkui. Tik laiku užginčijus pasiūlymą reikia arbitro: jis savininkui gali skirti nuo nulio iki viso užstato, likutis priklauso nuomininkui. **Bendra paskirstyta suma lygi užstatui**; arbitras atlygio negauna.
- Priskirtos lėšos kaupiasi atskiruose paskyrų likučiuose. `withdraw()` perveda **tik siuntėjo nenulinį likutį**, prieš pervedimą jį nunulinęs. Nesėkmingas pervedimas atšaukia veiksmą; pakartotinis ar pakartotinai įeinantis kvietimas negali išmokėti tų pačių lėšų dukart. Vieno gavėjo nesėkmė netrukdo kitam.
- Užbaigimas ar atšaukimas atlaisvina tik susijusią įrangą, nekeičia kitų nuomų ar jų lėšų. **Neatsiimti likučiai netrukdo naujai rezervacijai**.

Sutartyje saugomi įrangos duomenys, nuomų dalyviai, būsenos, terminai, ginčo priežastis, išskaita, laikomos bei paskirstytos sumos ir atsiimtini likučiai. Nuomos būsenų pokyčiai registruojami įvykiais su `itemId` ir `rentalId`. Dabartinius duomenis galima nuskaityti per `getItem()`, `getRental()` ir `withdrawalBalances()`.

## Būsenos, alternatyvos ir terminai

| Būsena | Leidžiamas veiksmas ir rezultatas |
| --- | --- |
| `Reserved` | Savininkas laiku patvirtina → `Accepted`. Savininkas arba nuomininkas atšaukia arba, pasibaigus patvirtinimo terminui, užbaigia rezervaciją → `Cancelled`, visas mokėjimas grąžintinas. |
| `Accepted` | Nuomininkas laiku patvirtina gavimą → `Active`. Bet kuri šalis atšaukia arba užbaigia pasibaigus atsiėmimo terminui → `Cancelled`, visas mokėjimas grąžintinas. |
| `Active` | Nuomininkas iki grąžinimo termino praneša apie grąžinimą → `ReturnRequested`. Nuo termino savininkas gali užbaigti nuomą → `Completed`, visas užstatas priskiriamas savininkui. |
| `ReturnRequested` | Savininkas laiku patvirtina → `Completed`, visas užstatas nuomininkui; arba pasiūlo išskaitą → `DeductionProposed`. Pasibaigus patikros terminui bet kuri šalis gali užbaigti nuomą → `Completed`, visas užstatas nuomininkui. |
| `DeductionProposed` | Nuomininkas laiku priima → `Completed`, užstatas padalijamas pagal pasiūlymą; arba užginčija → `Disputed`. Nuo atsakymo termino bet kuri nuomos šalis gali užbaigti nuomą → `Completed`, užstatą padalijant pagal neatsakytą pasiūlymą. |
| `Disputed` | Tik arbitras paskirsto užstatą → `Completed`. Iki sprendimo visas užstatas lieka sutartyje. |
| `Completed`, `Cancelled` | Galutinės nuomos būsenos. Įranga laisva, nauja rezervacija kuria kitą nuomos įrašą. |

Etapo pradžioje jo terminas apskaičiuojamas pagal `block.timestamp`, trukmės matuojamos sekundėmis. Įprastas atsakymas leidžiamas iki termino (`<`), termino pabaigos veiksmas – nuo jo (`>=`). Nuomos trukmė nustatoma kiekvienai įrangai, kitų etapų trukmės bendros.

**Terminai transakcijų automatiškai nesukuria**: atitinkamą veiksmą turi iškviesti tos nuomos savininkas arba nuomininkas. Arbitras ir pašaliniai tokių teisių neturi. Niekam neveikiant būsena nesikeičia, lėšos lieka sutartyje, įranga užimta.

## Ribos ir pasitikėjimas

- **Sutartis nepatikrina fizinio perdavimo**, grąžinimo, žalos, tapatybės ar teisinės nuosavybės ir neatpažįsta pakartotinai paskelbto fizinio daikto. Dalyviai tai tikrina už grandinės ribų; `Completed` negarantuoja fizinio prieinamumo kitai nuomai.
- **Ginčo teisingumas priklauso nuo arbitro**. Nėra jo sprendimo termino ar pakaitinio arbitro: jam neveikiant užstatas ir ta įranga lieka užblokuoti. Kitos nuomos ir jau priskirtų lėšų atsiėmimas gali tęstis.
- **Kompensaciją riboja užstatas**; sutartis nepriverčia grąžinti įrangos, neskaičiuoja papildomų skolų ar automatinių delspinigių.
- **Dalyviai patys seka terminus** ir moka transakcijų mokesčius; automatinių priminimų nėra. Apie grąžinimą pranešanti transakcija turi būti įvykdyta iki grąžinimo termino.
- **Duomenys vieši**, todėl aprašuose nesaugomi asmens duomenys, grandinėje – ginčo įrodymai. Nenumatytos rezervacijos būsimoms datoms, sąlygų ar savininko keitimas, įrašų trynimas, žetonai, platformos mokesčiai ar sutarties atnaujinimas.

## Paleidimas ir patikra

Reikia **Node.js 24.23.0** (`.nvmrc`) ir naršyklės MetaMask plėtinio. Naudojama Hardhat 3.24.0, Solidity 0.8.28, ethers.js 6.17.0, TypeScript 6.0.3, React 19.3.1 ir Vite 8.4.2; priklausomybės užfiksuotos `package-lock.json`. Projekto šaknyje:

```sh
npm ci
npm run typecheck
npm run compile
npm test
npm run build
```

Pirmajam diegimui ir kompiliatoriaus atsisiuntimui reikia interneto. Jei PowerShell blokuoja `npm.ps1`, naudokite `npm.cmd`.

`npm test` paleidžia 3 automatinius sutarties testus (`test/equipment-rental.ts`):

- Visą pagrindinį scenarijų – diegimą, įrangos paskelbimą, rezervaciją, gavimą, grąžinimą, ginčą, arbitražą ir abiejų dalyvių lėšų atsiėmimą.
- Neteisingos mokėjimo sumos atmetimą.
- Svetimos paskyros bandymo patvirtinti rezervaciją atmetimą, nekeičiant nuomos duomenų ar lėšų apskaitos.

Sutarties testai patys įdiegia naują sutartį laikiname vietiniame tinkle. Prieš `npm test` nereikia paleisti atskiro mazgo ar vykdyti diegimo komandos.

`npm run build` sukuria sąsajos versiją, kurią galima atverti per `npm run preview`.

Vietinį mazgą paleiskite viename terminale:

```sh
npm run node
```

Kitame terminale įdiekite sutartį:

```sh
npm run deploy -- --network localhost
```

`scripts/deploy.ts` įdiegia `EquipmentRental` ir sukuria vieną laisvą įrangos įrašą (`itemId = 1`, „Camera“). Nuomos mokestis – **0,01 ETH**, užstatas – **0,1 ETH**, taigi rezervuojant reikia tiksliai **0,11 ETH**. Nuomos trukmė – 24 valandos, kiekvieno atsakymo etapo trukmė – 1 valanda.

Naudojamos vietinio mazgo paskyros:

| Paskyra | Vaidmuo |
| --- | --- |
| 0 | Savininkas ir sutarties diegėjas |
| 1 | Nuomininkas |
| 2 | Arbitras |
| 3 | Pašalinis dalyvis neleistiniems veiksmams tikrinti |

Skriptas išveda sutarties ir dalyvių adresus. Diegiant `localhost` tinkle, jis įrašo tinklo ID, sutarties adresą ir ABI į `frontend/public/deployment.json`. DApp sutarties konfigūraciją nuskaito iš šio failo.

Įdiegimas dar nepradeda nuomos. Pakartotinis diegimas sukuria naują sutartį ir perrašo konfigūraciją. Parametrus ir pradinę įrangą galima pakeisti `scripts/deploy.ts` prieš diegiant. `--network localhost` nukreipia diegimą į veikiantį vietinį mazgą; be jo naudojamas laikinas tinklas, kurio būsena baigus skriptą neišlieka, o DApp konfigūracija neeksportuojama.

**RPC:** `http://127.0.0.1:8545`, **`chain ID`:** `31337`. Hardhat paskyros skirtos tik vietiniam kūrimui. Paleidus mazgą iš naujo būsena atkuriama iš pradžių.

Trečiame terminale paleiskite sąsają:

```sh
npm run dev
```

Atverkite terminale nurodytą adresą, paprastai `http://127.0.0.1:5173`. Vite ir RPC pasiekiami tik šiame kompiuteryje.

### MetaMask paskyros ir veiksmai

1. MetaMask pridėkite vietinį tinklą: pavadinimas „Hardhat Local“, RPC `http://127.0.0.1:8545`, grandinės ID `31337`, valiuta `ETH`. Pasirinkite šį tinklą.
2. Iš veikiančio Hardhat mazgo terminalo importuokite paskyrų 0, 1 ir 2 privačius raktus kaip atskiras MetaMask paskyras. Jų adresus sutikrinkite su diegimo skripto išvestimi. Tai viešai žinomi bandomieji raktai; naudokite juos tik vietiniame tinkle.
3. DApp paspauskite „Prijungti piniginę“ ir suteikite prieigą šioms paskyroms.
4. Pasirinkę nuomininko paskyrą rezervuokite „Camera“ už 0,11 ETH. Savininkas patvirtina rezervaciją; nuomininkas patvirtina įrangos gavimą, vėliau praneša apie grąžinimą.
5. Savininkas patvirtina švarų grąžinimą arba įveda išskaitą, pvz., `0.04` ETH. Nuomininkas gali ją priimti arba užginčyti. Ginčo atveju arbitras įveda savininkui skiriamą užstato dalį, pvz., `0.02` ETH; likutis skiriamas nuomininkui.
6. Savininkas ir nuomininkas savo paskyromis atskirai paspaudžia „Atsiimti lėšas“. Pavyzdyje savininkui priklauso 0,01 ETH mokestis ir 0,02 ETH užstato, nuomininkui – 0,08 ETH užstato. Tinklo transakcijų mokesčiai apskaitomi atskirai piniginėje.

Paskyrą keiskite MetaMask; sąsaja atnaujina jos duomenis ir galimus veiksmus. Transakcijas patvirtinkite piniginėje. Sąsaja rodo laukimą, rezultatą arba klaidą ir po patvirtinimo atnaujina duomenis.

Navigacijoje pasirinkite „Įranga“, „Nuomos ir istorija“ arba „Mano lėšos“. Įrangą galima filtruoti pagal prieinamumą ar savininką, o nuomas – pagal vykstančias ir istoriją. Nuomų sąraše ir istorijoje rodomos tik prijungtos paskyros nuomos, kuriose ji yra savininkė arba nuomininkė; arbitras mato visas nuomas. Vykstančių nuomų skaičiai atitinka šį sąrašą. Nuomos kortelėje rodomi būsena, dabartinis terminas ir kitas žingsnis; dalyvių adresai ir visi terminai išskleidžiami paspaudus „Dalyviai ir visi terminai“. Aktyvi paskyra, sutarties adresas ir bloko informacija pateikiami išskleidžiamoje ryšio informacijoje puslapio viršuje.

### Įrangos skelbimas ir kelios nuomos

Skiltyje „Įranga“ paspauskite „Paskelbti įrangą“ ir užpildykite formą: aprašą, nuomos mokestį ir užstatą ETH bei trukmę sveikomis sekundėmis, pvz., `86400` (24 valandos). Sumos ir trukmė turi būti teigiamos. Patvirtinus transakciją atsiranda nauja kortelė; savininku tampa ją pateikusi paskyra. Mokestis ir užstatas šiame žingsnyje nepervedami. Arbitras įrangos skelbti negali.

Kelių savininkų pavyzdžiui 0 paskyra gali paskelbti „Tripod“ (`0.02` ETH, `0.2` ETH, `86400` s), o papildomai į MetaMask importuota 3 paskyra – „Drill“ (`0.03` ETH, `0.3` ETH, `7200` s). 1 paskyra gali rezervuoti abu daiktus ir vykdyti nuomas atskirai; kiekvieną patvirtina jos savininkas. Užbaigus vieną nuomą kita lieka užimta ir jos užstatas neišmokamas. 3 paskyra šiame pavyzdyje yra antrojo daikto savininkė, todėl nebėra pašalinė jo nuomos atžvilgiu.

Patvirtinus gavimą savininkas jau gali atsiimti nuomos mokestį, nors užstatas dar laikomas sutartyje. Po grąžinimo užstatas paskirstomas atskirai; kiekvienas dalyvis atsiima savo bendrą likutį. `withdraw()` neleidžia pasirinkti vienos nuomos ar atskiros mokesčio dalies.

Atšaukę arba užbaigę nuomą rezervuokite tą pačią įrangą dar kartą. Nauja nuoma gauna kitą ID, o ankstesnė lieka skiltyje „Nuomos ir istorija“ su dalyviais, terminais ir paskirstymo rezultatu. Neatsiimti likučiai naujai rezervacijai netrukdo.

### Sąsajos ir sutarties funkcijos

| Sąsajos veiksmas | Sutarties funkcija |
| --- | --- |
| Paskelbti įrangą | `addItem(description, rentalFee, deposit, rentalDuration)`; sumos wei, trukmė sekundėmis |
| Rezervuoti ir sumokėti | `reserve(itemId)` su tikslia mokesčio ir užstato suma |
| Patvirtinti rezervaciją / įrangos gavimą | `acceptReservation(rentalId)` / `confirmCollection(rentalId)` |
| Atšaukti / užbaigti pasibaigusią rezervaciją | `cancelReservation(rentalId)` / `expireReservation(rentalId)` |
| Pranešti apie grąžinimą / prisiskirti užstatą dėl vėlavimo | `reportEquipmentReturned(rentalId)` / `claimOverdueDeposit(rentalId)` |
| Patvirtinti grąžinimą / pasiūlyti išskaitą | `approveReturn(rentalId)` / `proposeDeduction(rentalId, amount)` |
| Priimti / užginčyti išskaitą | `acceptDeduction(rentalId)` / `disputeDeduction(rentalId)` |
| Užbaigti nepatikrintą grąžinimą / neatsakytą išskaitą | `finalizeUnreviewedReturn(rentalId)` / `finalizeUnansweredDeduction(rentalId)` |
| Paskirstyti užstatą | `resolveDispute(rentalId, ownerAmount)` |
| Atsiimti lėšas | `withdraw()` |

ETH įvestyse naudokite tašką ir iki 18 skaitmenų po jo. Išskaita turi būti `(0, užstatas]`, arbitro savininkui skiriama dalis – `[0, užstatas]`.

### Pakartotinis diegimas ir tinklo atkūrimas

Norėdami pradėti nuo pradinės būsenos, sustabdykite vietinį mazgą su `Ctrl+C`, vėl paleiskite `npm run node` ir kitame terminale pakartokite `npm run deploy -- --network localhost`. Atnaujinkite DApp puslapį. Naudojant `npm run preview`, po naujo diegimo dar kartą vykdykite `npm run build`.

## Patikros rezultatai

Su Node.js 24.23.0 sėkmingai atliktos kompiliacija, abi TypeScript patikros, sąsajos produkcinis kūrimas ir 3 sutarties testai.

Naršyklėje su imituotu piniginės teikėju patikrinti pagrindinis scenarijus, alternatyvios eigos ir paskyros bei tinklo keitimas.

Su Chrome 159.0.8154.58 ir Playwright 1.65.2, naudojant tikrą atskirą vietinį Hardhat mazgą bei imituotą EIP-1193 teikėją, papildomai patikrinti skelbimai iš dviejų savininkų paskyrų, lygiagrečios nuomos, mokesčio atsiėmimas iki užstato paskirstymo, atšaukimas abiejose būsenose, pakartotinės rezervacijos su matoma istorija, švarūs grąžinimai, priimtos išskaitos, arbitražas ir visos penkios terminų eigos. Taip pat patikrintos skelbimo įvesties klaidos, piniginės atmetimas ir pakartojimas, dvigubo pateikimo blokavimas bei draudimas skelbti neprisijungus ar arbitro paskyra. Baigus nuomas ir atsiėmus visus likučius sutarties ETH balansas buvo nulinis; nepagautų naršyklės klaidų nebuvo.

**Rankinė MetaMask patikra dar neatlikta:** reikia patikrinti visą DApp eigą, paskyros pakeitimą ir transakcijos atšaukimą piniginėje.

Atnaujintoje sąsajoje su tuo pačiu imituotos piniginės metodu patikrinti filtrai, navigacija, skelbimas, visa ginčo eiga ir abiejų dalyvių lėšų atsiėmimas, švarus grąžinimas, priimta išskaita, atšaukimas ir terminų veiksmai. Patikrinti 1280 ir 390 px išdėstymai bei išskleisti adresai 320 px ekrane; horizontalaus slinkimo ir nepagautų naršyklės klaidų nepastebėta. Tai automatinės naršyklės patikros, ne rankinė MetaMask patikra.

Sąsajos vaizdai su imituotu piniginės teikėju:

| Vaizdas | 1280 px | 390 px |
| --- | --- | --- |
| Įrangos katalogas | ![Įrangos katalogas kompiuteryje](docs/interface-equipment-desktop.png) | ![Įrangos katalogas telefone](docs/interface-equipment-mobile.png) |
| Rezervacija | ![Rezervacija kompiuteryje](docs/interface-reservation-desktop.png) | ![Rezervacija telefone](docs/interface-reservation-mobile.png) |
| Arbitro sprendimas | ![Arbitro sprendimas kompiuteryje](docs/interface-arbitration-desktop.png) | ![Arbitro sprendimas telefone](docs/interface-arbitration-mobile.png) |
| Užstato paskirstymas | ![Užstato paskirstymas kompiuteryje](docs/interface-settlement-desktop.png) | ![Užstato paskirstymas telefone](docs/interface-settlement-mobile.png) |
| Atsiimtinos lėšos | ![Atsiimtinos lėšos kompiuteryje](docs/interface-funds-desktop.png) | ![Atsiimtinos lėšos telefone](docs/interface-funds-mobile.png) |

## Techniniai šaltiniai

Piniginės užklausos ir įvykiai remiasi [EIP-1193 specifikacija](https://github.com/ethereum/EIPs/blob/master/EIPS/eip-1193.md). `BrowserProvider`, `parseEther`, `formatEther` ir transakcijų laukimas naudojami pagal [ethers v6 dokumentaciją](https://docs.ethers.org/v6/single-page/).
