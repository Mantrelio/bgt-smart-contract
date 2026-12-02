# Įrangos nuoma su užstatu

`EquipmentRentalContract` modelis skirtas **įrangos rezervacijoms, nuomos mokesčiui ir užstatui valdyti**. Skirtingai nuo bazinio prekybos scenarijaus, įranga grąžinama ir nuomojama pakartotinai, o užstatas paskirstomas pagal grąžinimo patikrą arba arbitro sprendimą. Viena sutartis valdo kelių savininkų įrangą ir nepriklausomas nuomas.

**Įgyvendinimo būsena:** veikia Hardhat, TypeScript ir ethers.js aplinka bei `contracts/SetupCheck.sol` patikros sutartis. Toliau aprašytas nuomos modelis; nuomos sutartis ir DApp dar neįgyvendintos.

## Dalyviai ir teisės

| Dalyvis | Teisės ir ribos |
| --- | --- |
| **Savininkas** | Skelbia savo įrangą ir sąlygas, patvirtina ar atšaukia rezervaciją, tikrina grąžinimą, siūlo išskaitą, pradeda ginčą dėl vėlavimo ir atsiima jam priskirtas lėšas. Negali nuomotis savo įrangos ar vienašališkai pasiimti užstato. |
| **Nuomininkas** | Rezervuoja ir sumoka, iki atsiėmimo gali atšaukti rezervaciją, patvirtina gavimą, praneša apie grąžinimą, priima arba užginčija išskaitą ir atsiima savo lėšas. Negali pats patvirtinti grąžinimo patikros. |
| **Arbitras** | Tik esant ginčui paskirsto užstatą tarp savininko ir nuomininko. Negali skelbti ar nuomotis įrangos, keisti nuomos mokesčio ar skirti lėšų sau. |

Registracijos nereikia: savininką ir nuomininką nustato atitinkamos transakcijos `msg.sender`. Teisės tikrinamos Solidity sutartyje pagal konkrečią nuomą; ta pati paskyra gali nuomoti savo įrangą ir nuomotis svetimą. Vienos nuomos dalyvių adresai turi būti skirtingi ir nenuliniai. Diegėjas papildomų teisių negauna, viešus duomenis gali skaityti visi.

## Pagrindinis scenarijus

![Nuomos su ginču sekų diagrama](docs/main-scenario.svg)

1. Savininkas paskelbia įrangos aprašą, nuomos mokestį, užstatą ir trukmę (`addItem`). Sukuriamas `itemId`.
2. Nuomininkas rezervuoja laisvą įrangą (`reserve(itemId)`), sumokėdamas tiksliai mokestį ir užstatą. Sukuriamas `rentalId`, būsena tampa `Reserved`. Savininkas patvirtina rezervaciją (`acceptReservation` → `Accepted`).
3. Savininkas perduoda įrangą, nuomininkas patvirtina gavimą (`confirmCollection` → `Active`). Nuomos mokestis priskiriamas savininkui atsiimti, užstatas lieka sutartyje.
4. Nuomininkas fiziškai grąžina įrangą ir praneša apie tai (`reportEquipmentReturned` → `ReturnRequested`). Savininkas pasiūlo išskaitą (`proposeDeduction` → `DeductionProposed`), nuomininkas ją užginčija (`disputeDeduction` → `Disputed`).
5. Arbitras įvertina už grandinės ribų pateiktus įrodymus ir paskirsto užstatą (`resolveDispute` → `Completed`). Įranga atlaisvinama kitai rezervacijai.
6. Savininkas ir nuomininkas atskirai atsiima savo lėšas (`withdraw`). Savininkas nuomos mokestį gali atsiimti jau po gavimo patvirtinimo; atsiėmimas nekeičia nuomos būsenos.

## Alternatyvūs scenarijai

| Scenarijus | Veiksmai ir baigtis |
| --- | --- |
| **Grąžinimas be žalos** | Nuomininkas praneša apie grąžinimą, savininkas iki patikros termino jį patvirtina. Nuoma baigiama (`Completed`), visas užstatas priskiriamas nuomininkui. |
| **Rezervacijos atšaukimas** | Iki gavimo patvirtinimo savininkas arba nuomininkas atšaukia rezervaciją (`Reserved` arba `Accepted` → `Cancelled`). Nuomininkui priskiriamas visas mokestis ir užstatas. |
| **Nepatvirtinta rezervacija arba neatsiimta įranga** | Pasibaigus patvirtinimo arba atsiėmimo terminui savininkas ar nuomininkas užbaigia rezervaciją. Baigtis tokia pati kaip atšaukus: `Cancelled` ir visas mokėjimas nuomininkui. |
| **Sutarta išskaita** | Savininkas po grąžinimo laiku pasiūlo išskaitą, nuomininkas iki atsakymo termino ją priima. Nuoma baigiama (`Completed`), savininkui priskiriama išskaita, nuomininkui – užstato likutis. |
| **Savininkas nepatikrina grąžinimo** | Pasibaigus patikros terminui bet kuri nuomos šalis užbaigia nuomą (`ReturnRequested` → `Completed`). Visas užstatas priskiriamas nuomininkui. |
| **Nuomininkas neatsako į išskaitą** | Pasibaigus atsakymo terminui bet kuri nuomos šalis perduoda pasiūlymą arbitrui (`DeductionProposed` → `Disputed`). Tylėjimas išskaitos nepatvirtina; užstatas lieka sutartyje iki sprendimo. |
| **Pavėluotas grąžinimas** | Pasiekus grąžinimo terminą savininkas gali pradėti ginčą (`Active` → `Disputed`), kurį išsprendžia arbitras. Kol ginčas nepradėtas, nuomininkas gali pranešti apie pavėluotą grąžinimą ir tęsti įprastą patikrą. |
| **Neleistinas arba pakartotinis veiksmas** | Svetima paskyra, netinkama būsena, klaidinga mokėjimo suma ar pakartotinis užbaigimas lemia atmetimą. Nuomos duomenys ir lėšų apskaita nesikeičia. |

Visais užbaigimo ar atšaukimo atvejais atlaisvinama tik tos nuomos įranga. Priskirtas lėšas dalyviai atsiima atskirai per `withdraw()`; po gavimo patvirtinimo nuomos mokestis lieka savininkui.

## Taisyklės ir lėšos

- Vienas `itemId` reiškia vieną fizinį vienetą ir gali turėti **tik vieną nebaigtą nuomą**, įskaitant patikrą ar ginčą. Nauja rezervacija sukuria naują `rentalId`; istorija išlieka. Skirtingos įrangos nuomos nepriklausomos.
- Aprašas netuščias, mokestis, užstatas ir trukmės teigiami. **Įrangos sąlygos ir savininkas nekeičiami**; bendras arbitras ir etapų trukmės nustatomi diegiant ir taip pat nekeičiami.
- **Tik rezervacija priima ETH**: tiksliai pasirinktos įrangos mokestį ir užstatą, skaičiuojamus sveikaisiais wei. Įprasti tiesioginiai mokėjimai ir ETH prie kitų veiksmų atmetami.
- Nuomos veiksmai naudoja `rentalId`. Sutartis tikrina įrašo egzistavimą, jo ryšį su dabartine įrangos nuoma, **siuntėjo teises, būseną, terminą ir duomenis**. Pasenęs ID negali pakeisti naujos rezervacijos; atmestas veiksmas nekeičia būsenos ar apskaitos.
- Iki atsiėmimo atšaukus rezervaciją **grąžinamas visas mokėjimas**. Patvirtinus gavimą mokestis priklauso savininkui ir dėl vėlesnio ginčo negrąžinamas.
- Siūloma išskaita turi būti didesnė už nulį ir neviršyti užstato; pasiūlymas dar nesuteikia lėšų. Arbitras savininkui gali skirti nuo nulio iki viso užstato, likutis priklauso nuomininkui. **Bendra paskirstyta suma lygi užstatui**; arbitras atlygio negauna.
- Priskirtos lėšos kaupiasi atskiruose paskyrų likučiuose. `withdraw()` perveda **tik siuntėjo nenulinį likutį**, prieš pervedimą jį nunulinęs. Nesėkmingas pervedimas atšaukia veiksmą; pakartotinis ar pakartotinai įeinantis kvietimas negali išmokėti tų pačių lėšų dukart. Vieno gavėjo nesėkmė netrukdo kitam.
- Užbaigimas ar atšaukimas atlaisvina tik susijusią įrangą, nekeičia kitų nuomų ar jų lėšų. **Neatsiimti likučiai netrukdo naujai rezervacijai**.

Sutartyje saugomi įrangos duomenys, nuomų dalyviai, būsenos, terminai, ginčo priežastis, išskaita, laikomos bei paskirstytos sumos ir atsiimtini likučiai. Esminiai veiksmai registruojami įvykiais su `itemId` ir `rentalId`; dabartinius duomenis sąsaja skaito iš sutarties.

## Būsenos, alternatyvos ir terminai

| Būsena | Leidžiamas veiksmas ir rezultatas |
| --- | --- |
| `Reserved` | Savininkas laiku patvirtina → `Accepted`. Savininkas arba nuomininkas atšaukia arba, pasibaigus patvirtinimo terminui, užbaigia rezervaciją → `Cancelled`, visas mokėjimas grąžintinas. |
| `Accepted` | Nuomininkas laiku patvirtina gavimą → `Active`. Bet kuri šalis atšaukia arba užbaigia pasibaigus atsiėmimo terminui → `Cancelled`, visas mokėjimas grąžintinas. |
| `Active` | Nuomininkas praneša apie grąžinimą → `ReturnRequested`, net ir pavėluotai, kol nėra ginčo. Pasiekus grąžinimo terminą savininkas gali pradėti ginčą → `Disputed`. |
| `ReturnRequested` | Savininkas laiku patvirtina → `Completed`, visas užstatas nuomininkui; arba pasiūlo išskaitą → `DeductionProposed`. Pasibaigus patikros terminui bet kuri šalis gali užbaigti nuomą → `Completed`, visas užstatas nuomininkui. |
| `DeductionProposed` | Nuomininkas laiku priima → `Completed`, užstatas padalijamas pagal pasiūlymą; arba užginčija → `Disputed`. Pasibaigus atsakymo terminui bet kuri šalis perduoda ginčą arbitrui → `Disputed`; tylėjimas nėra sutikimas. |
| `Disputed` | Tik arbitras paskirsto užstatą → `Completed`. Iki sprendimo visas užstatas lieka sutartyje. |
| `Completed`, `Cancelled` | Galutinės nuomos būsenos. Įranga laisva, nauja rezervacija kuria kitą nuomos įrašą. |

Etapo pradžioje jo terminas apskaičiuojamas pagal `block.timestamp`, trukmės matuojamos sekundėmis. Įprastas atsakymas leidžiamas iki termino (`<`), termino pabaigos veiksmas – nuo jo (`>=`). Nuomos trukmė nustatoma kiekvienai įrangai, kitų etapų trukmės bendros.

**Terminai transakcijų automatiškai nesukuria**: atitinkamą veiksmą turi iškviesti tos nuomos savininkas arba nuomininkas. Arbitras ir pašaliniai tokių teisių neturi. Niekam neveikiant būsena nesikeičia, lėšos lieka sutartyje, įranga užimta.

## Ribos ir pasitikėjimas

- **Sutartis nepatikrina fizinio perdavimo**, grąžinimo, žalos, tapatybės ar teisinės nuosavybės ir neatpažįsta pakartotinai paskelbto fizinio daikto. Dalyviai tai tikrina už grandinės ribų; `Completed` negarantuoja fizinio prieinamumo kitai nuomai.
- **Ginčo teisingumas priklauso nuo arbitro**. Nėra jo sprendimo termino ar pakaitinio arbitro: jam neveikiant užstatas ir ta įranga lieka užblokuoti. Kitos nuomos ir jau priskirtų lėšų atsiėmimas gali tęstis.
- **Kompensaciją riboja užstatas**; sutartis nepriverčia grąžinti įrangos, neskaičiuoja papildomų skolų ar automatinių delspinigių.
- **Transakcijų vykdymo tvarka svarbi**: pavėluoto grąžinimo ir ginčo atveju pirmoji įvykdyta transakcija nustato būseną. Dalyviai patys seka terminus ir moka transakcijų mokesčius; automatinių priminimų nėra.
- **Duomenys vieši**, todėl aprašuose nesaugomi asmens duomenys, grandinėje – ginčo įrodymai. Nenumatytos rezervacijos būsimoms datoms, sąlygų ar savininko keitimas, įrašų trynimas, žetonai, platformos mokesčiai ar sutarties atnaujinimas.

## Paleidimas ir patikra

Reikia **Node.js 24** (`.nvmrc`). Naudojama Hardhat 3.24.0, Solidity 0.8.28, ethers.js 6.17.0 ir TypeScript 6.0.3; priklausomybės užfiksuotos `package-lock.json`. Projekto šaknyje:

```sh
npm ci
npm run typecheck
npm run compile
npm test
npm run accounts
```

Pirmajam diegimui ir kompiliatoriaus atsisiuntimui reikia interneto. Jei PowerShell blokuoja `npm.ps1`, naudokite `npm.cmd`.

`test/setup.ts` tikrina keturias atskiras finansuotas paskyras ir `SetupCheck` įdiegimą bei nuskaitymą. `scripts/accounts.ts` išveda pirmų keturių paskyrų adresus ir likučius. **Nuomos modelio šie testai dar netikrina**.

Vietinį mazgą paleiskite viename terminale:

```sh
npm run node
```

Kitame patikrinkite paskyras:

```sh
npm run accounts -- --network localhost
```

**RPC:** `http://127.0.0.1:8545`, **`chain ID`:** `31337`. Hardhat paskyros skirtos tik vietiniam kūrimui. Paleidus mazgą iš naujo būsena atkuriama iš pradžių.
