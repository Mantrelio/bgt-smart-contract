# Įrangos nuoma su užstatu

`EquipmentRentalContract` modelis skirtas įrangos nuomai tarp kelių dalyvių. Savininkas paskelbia įrangą ir nuomos sąlygas, nuomininkas sumoka nuomos mokestį bei užstatą, o sutartis valdo rezervaciją, nuomos būseną ir lėšų paskirstymą. Kilus nesutarimui dėl užstato, sprendimą priima bendras ginčų sprendėjas (arbitras).

Toliau aprašytas numatytas modelio veikimas. Šiuo metu repozitorijoje yra Hardhat, TypeScript ir ethers.js aplinka bei `contracts/SetupCheck.sol` patikros sutartis, išsauganti ją įdiegusios paskyros adresą. Nuomos sutartis ir decentralizuota interneto sąsaja (DApp) dar neįgyvendintos.

## Dalyviai ir jų teisės

| Dalyvis | Leidžiami veiksmai | Prieigos ribos |
| --- | --- | --- |
| Įrangos savininkas | Paskelbti savo įrangą ir jos sąlygas; patvirtinti arba atšaukti savo įrangos rezervaciją; patvirtinti grąžinimą arba pasiūlyti išskaitą iš užstato; pradėti ginčą dėl pavėluoto grąžinimo; atlikti leidžiamus veiksmus pasibaigus terminams; atsiimti jam priskirtas lėšas. | Gali valdyti tik su savo įranga susijusias nuomas. Negali išsinuomoti savo įrangos, vienasmeniškai pasiimti užstato ar keisti jau paskelbtų sąlygų. |
| Nuomininkas | Rezervuoti laisvą įrangą ir sumokėti; atšaukti rezervaciją iki atsiėmimo; patvirtinti atsiėmimą; pranešti apie grąžinimą; priimti arba užginčyti išskaitą; atlikti leidžiamus veiksmus pasibaigus terminams; atsiimti jam priskirtas lėšas. | Gali veikti tik savo nuomos įrašuose. Negali pats patvirtinti grąžinimo patikros ar nuspręsti ginčo baigties. |
| Ginčų sprendėjas | Esant ginčui, paskirstyti užstatą tarp konkrečios įrangos savininko ir nuomininko. | Negali skelbti ar nuomotis įrangos, keisti nuomos mokesčio, skirti lėšų sau, atlikti veiksmų dėl pasibaigusių terminų ar įsikišti į nuomą, kurioje ginčo nėra. |

Teisės nustatomos pagal konkrečią įrangą ir nuomą. Ta pati paskyra gali būti vienos įrangos savininkė ir kitos įrangos nuomininkė, net jei abi nuomos vyksta vienu metu. Vienoje nuomoje savininko, nuomininko ir ginčų sprendėjo adresai turi būti skirtingi ir nenuliniai. Atskiros paskyrų registracijos nereikia.

Savininkas nustatomas pagal įrangą paskelbusios transakcijos siuntėją (`msg.sender`), nuomininkas – pagal rezervaciją atlikusį siuntėją. Įrangos savininko ir bendro ginčų sprendėjo adresai nekeičiami. Viešus duomenis gali skaityti visi, tačiau svetimos nuomos keisti negalima. Sutarties įdiegimas papildomų administravimo teisių nesuteikia. Leidimai tikrinami pačioje Solidity sutartyje, nepriklausomai nuo sąsajoje rodomų mygtukų.

## Pagrindinis scenarijus su ginču

Šiame scenarijuje nuomininkas grąžina įrangą, tačiau nesutinka su savininko pasiūlyta išskaita. Ginčų sprendėjas paskirsto užstatą. Pavyzdyje dalis užstato skiriama savininkui, likusi dalis – nuomininkui, todėl abu turi atsiimtinų lėšų.

![Pagrindinio nuomos scenarijaus su ginču sekų diagrama](docs/main-scenario.svg)

[Redaguojama draw.io diagrama](docs/main-scenario.drawio).

| Etapas | Dalyvių veiksmai ir rezultatas |
| --- | --- |
| 1. Įrangos paskelbimas | Savininkas paskelbia įrangos aprašą, nuomos mokestį, užstatą ir nuomos trukmę (`addItem`). Sukuriamas unikalus įrangos identifikatorius `itemId`. Įranga tampa laisva. |
| 2. Rezervacija ir patvirtinimas | Nuomininkas pasirenka laisvą įrangą ir per `reserve(itemId)` sumoka tiksliai jos nuomos mokesčio bei užstato sumą. Sukuriamas naujas nuomos įrašas su `rentalId` ir būsena `Reserved`. Savininkas laiku patvirtina rezervaciją (`acceptReservation`); būsena tampa `Accepted`, nustatomas atsiėmimo terminas. Visas mokėjimas dar laikomas sutartyje. |
| 3. Atsiėmimas ir naudojimas | Savininkas fiziškai perduoda įrangą. Nuomininkas patvirtina jos gavimą (`confirmCollection`); būsena tampa `Active`, nustatomas grąžinimo terminas. Nuomos mokestis priskiriamas savininkui atsiimti, o užstatas lieka laikomas sutartyje. |
| 4. Grąžinimas ir ginčo sprendimas | Nuomininkas fiziškai grąžina įrangą ir apie tai praneša (`reportEquipmentReturned`). Būsena tampa `ReturnRequested`, prasideda patikros laikotarpis. Savininkas laiku pasiūlo išskaitą (`proposeDeduction`); būsena tampa `DeductionProposed`, nustatomas atsakymo terminas. Nuomininkas laiku užginčija pasiūlymą (`disputeDeduction`); būsena tampa `Disputed`, visas užstatas lieka sutartyje. Ginčų sprendėjas įvertina už blokų grandinės ribų pateiktą informaciją ir paskirsto užstatą (`resolveDispute`). Būsena tampa `Completed`, priskiriamos abiejų šalių atsiimtinos sumos, įranga atlaisvinama kitai rezervacijai. |
| 5. Lėšų atsiėmimas | Savininkas ir nuomininkas atskirai atsiima savo lėšas (`withdraw`). Jei savininkas nuomos mokesčio dar neatsiėmė, jis atsiima mokestį kartu su jam paskirta užstato dalimi. Nuomininkas atsiima jam paskirtą užstato likutį. Lėšų atsiėmimas nuomos būsenos nekeičia. |

Savininkas nuomos mokestį gali atsiimti iškart po atsiėmimo patvirtinimo; neprivalo laukti ginčo pabaigos. Įrangą galima rezervuoti iš naujo iškart užbaigus nuomą, net jei ankstesni dalyviai dar neatsiėmė savo lėšų.

## Modelio taisyklės

1. Viena sutartis valdo kelias skirtingų savininkų įrangos pozicijas ir jų nuomos istoriją. Vienas `itemId` reiškia vieną fizinį įrangos vienetą. Įrangos ir nuomos identifikatoriai prasideda nuo vieneto ir didėja; užbaigti įrašai neperrašomi naujomis nuomomis.
2. Viena įranga gali turėti tik vieną nebaigtą nuomą. Rezervacija, naudojimas, grąžinimo patikra, išskaitos derinimas ir ginčas užima įrangą. Skirtingos įrangos nuomos vyksta nepriklausomai, o tas pats nuomininkas gali nuomotis kelis vienetus.
3. Įrangos aprašas negali būti tuščias. Nuomos mokestis, užstatas ir visos trukmės turi būti didesni už nulį. Apraše nesaugomi asmens duomenys. Paskelbus įrangą jos sąlygos nekeičiamos; bendras ginčų sprendėjas ir terminų trukmės nustatomi diegiant sutartį ir taip pat nekeičiami.
4. Rezervuojant priimama tik tiksli pasirinktos įrangos nuomos mokesčio ir užstato suma ETH valiuta. Skaičiavimai atliekami sveikaisiais wei vienetais. ETH priima tik rezervavimo veiksmas; įprasti tiesioginiai mokėjimai ir ETH pridėjimas prie kitų veiksmų atmetami.
5. Esamos nuomos veiksmai atliekami pagal jos `rentalId`. Sutartis patikrina, kad įrašas egzistuoja ir yra susietos įrangos dabartinė nebaigta nuoma, tada tikrina siuntėjo teises, būseną, terminą ir duomenis. Pasenusio nuomos identifikatoriaus negalima panaudoti vėlesnei rezervacijai pakeisti. Netinkamas veiksmas atmetamas nepakeitus būsenos ar apskaitos.
6. Iki atsiėmimo atšaukus rezervaciją grąžintina visa sumokėta suma. Patvirtinus atsiėmimą nuomos mokestis priklauso savininkui ir dėl vėlesnio ginčo negrąžinamas. Užstatas lieka sutartyje iki jo paskirstymo.
7. Išskaitos pasiūlymas pats savaime lėšų savininkui nesuteikia. Siūloma išskaita turi būti didesnė už nulį ir neviršyti užstato. Ginčų sprendėjas gali skirti savininkui nuo nulio iki viso užstato; likutis priklauso nuomininkui. Galutinių abiejų šalių užstato dalių suma lygi visam užstatui. Ginčų sprendėjas negauna atlygio ir negali keisti jau uždirbto nuomos mokesčio.
8. Lėšų priskyrimas ir ETH pervedimas yra atskiri veiksmai. `withdraw()` leidžia atsiimti tik siuntėjui sukauptą nenulinį likutį iš visų jo nuomų. Kito įrašo lėšos ar anksčiau sukauptas likutis negali būti panaudoti svetimai nuomai padengti ar perrašyti.
9. Prieš išorinį ETH pervedimą atsiimamas likutis nunulinamas; nesėkmingas pervedimas atšaukia visą atsiėmimo veiksmą, todėl teisė į lėšas neprarandama. Pakartotinis ar pakartotinai į sutartį įeinantis kvietimas negali išmokėti tų pačių lėšų du kartus. Vieno gavėjo nesėkmingas atsiėmimas netrukdo kitam gavėjui.
10. Užbaigus ar atšaukus nuomą atlaisvinama tik su ja susijusi įranga. Jos nuomos įrašas, galutinis užstato paskirstymas ir istorija išlieka. Vienos nuomos užbaigimas negali pakeisti kitų nuomų terminų, būsenų ar lėšų.

Sutartyje saugomi įrangos savininkai ir sąlygos, nuomų dalyviai, būsenos, terminai, ginčo priežastis, siūloma išskaita, laikomos bei galutinai paskirstytos sumos ir paskyrų atsiimtini likučiai. Esminiai veiksmai registruojami įvykiais. Nuomos eigos įvykiuose nurodomi abu identifikatoriai: `itemId` ir `rentalId`. Sąsaja dabartinius duomenis skaito iš sutarties.

## Būsenos ir jų pokyčiai

| Būsena | Reikšmė |
| --- | --- |
| `Reserved` | Nuomininkas sumokėjo; laukiama savininko patvirtinimo. |
| `Accepted` | Savininkas patvirtino rezervaciją; laukiama įrangos atsiėmimo. |
| `Active` | Nuomininkas patvirtino atsiėmimą; įranga naudojama. |
| `ReturnRequested` | Nuomininkas pranešė apie fizinį grąžinimą; laukiama savininko patikros. |
| `DeductionProposed` | Savininkas pasiūlė išskaitą; laukiama nuomininko atsakymo. |
| `Disputed` | Pradėtas ginčas; laukiama ginčų sprendėjo sprendimo. |
| `Completed` | Nuoma užbaigta ir užstatas paskirstytas. |
| `Cancelled` | Nuoma atšaukta iki atsiėmimo; visas mokėjimas priskirtas nuomininkui atsiimti. |

Pagrindinio scenarijaus būsenų seka:

```text
Reserved → Accepted → Active → ReturnRequested → DeductionProposed → Disputed → Completed
```

| Pradinė būsena | Veiksmas ir kas jį atlieka | Nauja būsena ir rezultatas |
| --- | --- | --- |
| Nuomos įrašo nėra, įranga laisva | Nuomininkas rezervuoja įrangą ir sumoka. | `Reserved`; sukuriamas naujas nuomos įrašas ir patvirtinimo terminas. |
| `Reserved` | Savininkas patvirtina iki patvirtinimo termino. | `Accepted`; nustatomas atsiėmimo terminas. |
| `Reserved` arba `Accepted` | Savininkas arba nuomininkas atšaukia rezervaciją. | `Cancelled`; visas mokėjimas priskiriamas nuomininkui. |
| `Reserved` arba `Accepted` | Savininkas arba nuomininkas užbaigia rezervaciją pasibaigus atitinkamai patvirtinimo arba atsiėmimo terminui. | `Cancelled`; visas mokėjimas priskiriamas nuomininkui. |
| `Accepted` | Nuomininkas patvirtina atsiėmimą iki atsiėmimo termino. | `Active`; nustatomas grąžinimo terminas, nuomos mokestis priskiriamas savininkui. |
| `Active` | Nuomininkas praneša apie grąžinimą. | `ReturnRequested`; nustatomas patikros terminas. Galima pranešti ir pavėluotai, kol nepradėtas ginčas. |
| `Active` | Savininkas pradeda ginčą pasiekus grąžinimo terminą. | `Disputed`; užstatas lieka sutartyje, ginčo priežastis – pavėluotas grąžinimas. |
| `ReturnRequested` | Savininkas patvirtina grąžinimą iki patikros termino. | `Completed`; visas užstatas priskiriamas nuomininkui. |
| `ReturnRequested` | Savininkas pasiūlo išskaitą iki patikros termino. | `DeductionProposed`; nustatomas nuomininko atsakymo terminas. |
| `ReturnRequested` | Savininkas arba nuomininkas užbaigia neperžiūrėtą grąžinimą pasibaigus patikros terminui. | `Completed`; visas užstatas priskiriamas nuomininkui. |
| `DeductionProposed` | Nuomininkas priima pasiūlymą iki atsakymo termino. | `Completed`; siūlyta suma priskiriama savininkui, likutis – nuomininkui. |
| `DeductionProposed` | Nuomininkas užginčija pasiūlymą iki atsakymo termino. | `Disputed`; užstatas lieka sutartyje, ginčo priežastis – siūloma išskaita. |
| `DeductionProposed` | Savininkas arba nuomininkas perduoda neatsakytą pasiūlymą ginčų sprendėjui pasibaigus atsakymo terminui. | `Disputed`; tylėjimas nelaikomas sutikimu su išskaita. |
| `Disputed` | Ginčų sprendėjas paskirsto užstatą. | `Completed`; savininkui ir nuomininkui priskiriamos nustatytos užstato dalys. |

`Completed` ir `Cancelled` yra galutinės konkretaus nuomos įrašo būsenos. Nauja tos pačios įrangos rezervacija sukuria naują įrašą. Laisvumas nustatomas pagal įrangos nebaigtos nuomos identifikatorių: nulis reiškia, kad ją galima rezervuoti. `withdraw()` nekeičia nei nuomos būsenos, nei įrangos laisvumo.

## Terminai ir dalyvių neveikimas

Patvirtinimo, atsiėmimo, patikros ir atsakymo trukmės nustatomos diegiant sutartį. Nuomos trukmė nustatoma atskirai kiekvienai įrangai. Visos trukmės matuojamos sekundėmis; konkretūs terminai skaičiuojami sutartyje pagal `block.timestamp`, kai prasideda atitinkamas etapas.

Įprastas atsakymas leidžiamas tik kol `block.timestamp < terminas`. Veiksmas dėl pasibaigusio termino leidžiamas nuo `block.timestamp >= terminas`. Taip taisyklės nepersidengia tiksliai termino momentu.

Pasibaigęs terminas pats transakcijos nesukuria. Rezervacijos užbaigimą, neperžiūrėto grąžinimo užbaigimą ar neatsakyto pasiūlymo perdavimą ginčų sprendėjui turi iškviesti konkrečios nuomos savininkas arba nuomininkas. Ginčą dėl pavėluoto grąžinimo gali pradėti tik savininkas. Kol niekas neatlieka leidžiamo veiksmo, būsena ir laikomos lėšos nesikeičia, įranga lieka užimta.

## Modelio ribos ir pasitikėjimo prielaidos

- **Fiziniai veiksmai nepatikrinami.** Sutartis negali nustatyti, ar įranga tikrai perduota, grąžinta, sugadinta ar apskritai egzistuoja. Ji remiasi dalyvių pranešimais. Nuomininko pranešimas apie grąžinimą nėra nepriklausomas grąžinimo įrodymas.
- **Teisinė nuosavybė ir tapatybė nepatikrinamos.** Paskelbimas užfiksuoja paskyros pareiškimą apie nuosavybę. Sutartis negali užkirsti kelio tam pačiam fiziniam daiktui būti paskelbtam keliais identifikatoriais ar skirtingų paskyrų. Įrangą ir kitą šalį reikia patikrinti už blokų grandinės ribų.
- **Ginčo teisingumas priklauso nuo ginčų sprendėjo.** Įrodymai ir susitarimai perduodami už blokų grandinės ribų; sutartis tik patikrina sprendėjo adresą, ginčo būseną ir skirstomos sumos ribas. Ji negali įvertinti žalos ar užtikrinti, kad sprendimas sąžiningas.
- **Ginčų sprendėjo neveikimas gali užblokuoti nuomą.** Ginčui išspręsti nenustatytas terminas ar atsarginis sprendėjas. Jam nepriėmus sprendimo, užstatas lieka sutartyje, o ta įranga negali būti rezervuota iš naujo. Kitų įrangos vienetų nuomos ir jau priskirtų lėšų atsiėmimas gali vykti toliau.
- **Žalos atlyginimą riboja užstatas.** Sutartis negali priversti grąžinti įrangos ar padengti didesnių nuostolių. Papildomos skolos ir automatiniai delspinigiai neskaičiuojami.
- **Pinigų paskirstymas neįrodo fizinio prieinamumo.** Būsena `Completed` atlaisvina įrangą sutartyje, bet negarantuoja, kad ji fiziškai paruošta kitai nuomai. Savininkas turi priimti tik įvykdomą rezervaciją arba ją atšaukti, grąžindamas visą mokėjimą.
- **Svarbi transakcijų vykdymo tvarka.** Jei pavėluoto grąžinimo pranešimas ir savininko ginčas pateikiami beveik tuo pačiu metu, pirmoji įvykdyta transakcija nustato naują būseną. Kita transakcija vertinama pagal jau pakeistą būseną.
- **Automatiniai priminimai ir mokėjimai nenumatyti.** Dalyviai turi sekti būseną, terminus ir patys pateikti transakcijas. Sutartis negarantuoja pranešimų gavimo, tinklo patvirtinimo laiko ar ETH kainos stabilumo. Transakcijų mokesčius moka jas siunčiantys dalyviai.
- **Duomenys yra vieši.** Paskyrų adresai, įrangos aprašai, mokėjimai ir nuomos istorija nėra konfidencialūs. Asmens duomenų ir ginčo įrodymų grandinėje saugoti nereikia.
- **Apimtis ribota.** Nenumatytos rezervacijos būsimoms datoms, persidengiančios to paties daikto nuomos, įrangos sąlygų ar savininko keitimas, įrašų trynimas, žetonai, NFT, platformos mokesčiai ir sutarties atnaujinimas.

## Diegimas ir patikra

Reikalinga Node.js 24 versija, nurodyta `.nvmrc`. Komandos vykdomos projekto šakniniame aplanke:

```sh
npm ci
npm run typecheck
npm run compile
npm test
npm run accounts
```

Windows PowerShell aplinkoje, jeigu blokuojamas `npm.ps1`, naudokite `npm.cmd`. Priklausomybių versijos užfiksuotos `package-lock.json`. Pirmajam diegimui ir Solidity kompiliatoriaus atsisiuntimui reikia interneto.

`test/setup.ts` patikrina keturias atskiras, finansuotas vietinio tinklo paskyras ir patikros sutarties įdiegimą bei duomenų nuskaitymą. `scripts/accounts.ts` išveda pirmų keturių paskyrų adresus ir likučius.

## Vietinis tinklas

Viename terminale paleiskite mazgą:

```sh
npm run node
```

Kitame terminale patikrinkite paskyras per RPC:

```sh
npm run accounts -- --network localhost
```

RPC adresas: `http://127.0.0.1:8545`. Tinklo identifikatorius (`chain ID`): `31337`. Numatytosios Hardhat paskyros skirtos tik vietiniam kūrimui. Paleidus mazgą iš naujo, jo būsena atkuriama iš pradžių.
