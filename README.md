# Išmaniųjų sutarčių projekto aplinka

Hardhat, TypeScript ir ethers.js aplinka Solidity projektui. `contracts/SetupCheck.sol` yra tik aplinkos patikros sutartis: ji išsaugo ją įdiegusios paskyros adresą.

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
