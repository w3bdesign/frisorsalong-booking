# Personvern (GDPR)

Arbeidsdokument for salongen og den som drifter systemet. Det følger
[Datatilsynets sjekkliste for virksomheter](https://www.datatilsynet.no/rettigheter-og-plikter/virksomhetenes-plikter/sjekkliste/).

**Dette er ikke juridisk rådgivning, og ikke et bevis på at salongen følger GDPR.**
Forslagene her må bekreftes av salongen. Fyll ut alt som er merket `[FYLL INN]`,
og se over dokumentet minst én gang i året.

- **Behandlingsansvarlig:** salongen, `[FYLL INN: navn, org.nr., kontakt]`
- **Databehandler:** den som drifter systemet, `[FYLL INN: navn, org.nr., kontakt]`
- **Sist gjennomgått:** `[FYLL INN: dato og navn]`

## 1. Datatilsynets sjekkliste

| Punkt | Status | Hvordan |
|---|---|---|
| Personvernprinsippene | Salongen må gjøre | Les dem før oppstart |
| Hvilke opplysninger behandles | På plass, må bekreftes | Protokollen i del 2 |
| Klart formål | På plass, må bekreftes | Protokollen i del 2 |
| Behandlingsgrunnlag | Salongen må gjøre | Bekreft forslagene i del 2 |
| Særlige kategorier (helse osv.) | Skal ikke forekomme | Notatfeltet ber de ansatte om å ikke skrive slikt. Gi dem beskjed om det også |
| Informasjonsplikten | Delvis på plass | Kunder: siden `/personvern`. Fyll ut «Kontakt for personvern» under Innstillinger. Ansatte: salongen må informere dem, se del 6 |
| De registrertes rettigheter | Rutine klar | Del 3 |
| Innebygd personvern | På plass | Telefonnummer er frivillig, sletting er automatisk, og det finnes ingen åpen kunderegistrering |
| Databehandleravtaler | Salongen og drifter må gjøre | Salong–drifter, og drifter–leverandører av server og sikkerhetskopier |
| Overføring ut av EØS | Må avklares | Velg server og lagring i EØS. `[FYLL INN: leverandør og land]` |
| Vurdering av personvernkonsekvenser (DPIA) | Trolig ikke nødvendig, må bekreftes | Del 5 |
| Personvernombud | Trolig ikke nødvendig, må bekreftes | Del 5 |
| Internkontroll og informasjonssikkerhet | Delvis på plass | Totrinnsinnlogging for administratorer, roller, revisjonslogg, HTTPS og daglig sikkerhetskopi. Se `DEPLOY.md`. Test gjenoppretting |
| Avvik | Rutine klar | Del 4 |
| Protokoll | Utkast klart | Del 2 |

## 2. Protokoll over behandlingsaktiviteter

Grunnlagene er forslag. «Bokstav b» og så videre viser til personvernforordningen artikkel 6 nr. 1.

| Aktivitet | Formål | Opplysninger | Hvem | Grunnlag (forslag) | Mottakere | Lagringstid |
|---|---|---|---|---|---|---|
| Kø og bestilling | Holde orden på køen og nå kunden | Fornavn, telefon (frivillig), tjeneste, tidspunkt, notat | Kunder | Avtale (b) | Drifter, serverleverandør. Fornavnet er synlig for alle på skjermen og i køoversikten | 30 dager, deretter anonymt |
| Regnskap | Oppfylle bokføringsreglene | Tjeneste, beløp, tidspunkt, ansatt | Ansatte (kunden er anonym etter 30 dager) | Rettslig forpliktelse (c) | Regnskapsfører `[FYLL INN]` | `[FYLL INN: avklar med regnskapsfører]` |
| Ansattkontoer | Innlogging og vaktliste | Navn, e-post, telefon, arbeidstid, kryptert totrinnsnøkkel | Ansatte | Avtale (b) | Drifter, serverleverandør | Så lenge personen er ansatt. **Slettes ikke automatisk**, se del 3 |
| Revisjonslogg | Oppdage og undersøke misbruk | Bruker-id, handling, tidspunkt, IP-adresse ved innlogging | Ansatte | Berettiget interesse (f) | Drifter, serverleverandør | 365 dager |
| Feillogger og begrensning av trafikk | Drift og vern mot misbruk | IP-adresse | Alle som bruker nettstedet | Berettiget interesse (f) | Drifter, serverleverandør | Begrensningen: bare i minnet. Feillogger: overskrives ved 30 MB per tjeneste, ikke etter en fast tid |
| Sikkerhetskopier | Gjenopprette data | Alt over unntatt feillogger | Kunder og ansatte | Berettiget interesse (f) | Lagringsleverandør `[FYLL INN]` | Opptil 16 dager |

Nettbetaling er ikke i bruk. Skal den slås på med en ekte leverandør, må
protokollen, personvernsiden og avtalene oppdateres først.

## 3. Når noen ber om innsyn, retting eller sletting

Svar **innen en måned**, og noter dato, krav og svar.

1. **Sjekk at det er riktig person.** Kunder har ikke konto. Spør om fornavn, telefonnummer og omtrent når de var der. Be aldri om kopi av legitimasjon.
2. **Finn kunden.** Etter 30 dager er navn og nummer borte, og kunden kan ikke lenger finnes. Si det i svaret.
3. **Utlever, rett eller slett** med kommandoene under.
4. **Svar** med det som ble gjort, og hvor lenge opplysningene kan ligge i sikkerhetskopier.

Åpne databasen på serveren:

```bash
docker compose -f docker-compose.yml -f deploy/docker-compose.prod.yml exec db \
  sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
```

Finn kunden, og kopier `id`:

```sql
SELECT u.id, u."firstName", u."phoneNumber", b."startTime"
FROM users u JOIN bookings b ON b.customer_id = u.id
WHERE u.role = 'customer' AND u."firstName" ILIKE 'Kari%'
ORDER BY b."startTime" DESC;
```

```sql
\set kunde 'lim-inn-id-her'
```

Innsyn og utlevering (alt som er lagret om kunden, som JSON):

```sql
SELECT jsonb_pretty(jsonb_build_object(
  'fornavn', u."firstName", 'telefon', u."phoneNumber", 'registrert', u."createdAt",
  'bestillinger', (SELECT jsonb_agg(jsonb_build_object(
      'tid', b."startTime", 'tjeneste', s.name, 'ansatt', eu."firstName", 'status', b.status,
      'pris', b."totalPrice", 'notat', b.notes, 'avbestillingsgrunn', b."cancellationReason"))
    FROM bookings b
    JOIN services s ON s.id = b.service_id
    JOIN employees e ON e.id = b.employee_id
    JOIN users eu ON eu.id = e.user_id
    WHERE b.customer_id = u.id)))
FROM users u WHERE u.id = :'kunde' AND u.role = 'customer';
```

Retting:

```sql
UPDATE users SET "firstName" = 'Nytt navn', "phoneNumber" = NULL
WHERE id = :'kunde' AND role = 'customer';
```

Sletting nå (samme anonymisering som skjer automatisk etter 30 dager). Står
kunden fortsatt i køen, må bestillingen fullføres eller avbestilles først:

```sql
BEGIN;
UPDATE bookings SET notes = NULL, "cancellationReason" = NULL
WHERE customer_id = (SELECT id FROM users WHERE id = :'kunde' AND role = 'customer');
UPDATE users SET "firstName" = 'Anonym', "phoneNumber" = NULL, email = 'anonym_' || id || '@temp.com'
WHERE id = :'kunde' AND role = 'customer';
COMMIT;
```

**Etter en gjenoppretting** fra sikkerhetskopi: slett på nytt alle som ble slettet
etter at kopien ble tatt. Før derfor en liste over slettede id-er (bare id og dato)
utenfor databasen, og behold den i 16 dager.

**Tidligere ansatte:** å slette en ansatt i adminpanelet stenger bare tilgangen.
Navn, e-post og telefon blir liggende. Salongen må bestemme når de skal fjernes:
`[FYLL INN]`.

## 4. Avvik (brudd på personopplysningssikkerheten)

For eksempel innbrudd, tapt mobil med innlogging, en sikkerhetskopi på avveie eller
at noen har sett opplysninger de ikke skulle se.

1. **Stans det.** Steng kontoen under Ansatte, tilbakestill passordet, eller ta tjenesten ned.
2. **Drifter varsler salongen uten ugrunnet opphold**, også før alt er klart. Kontakt: `[FYLL INN]`
3. **Finn ut hva som skjedde.** Se i revisjonsloggen (`audit_events`, se «Audit log» i `DEPLOY.md`) og feilloggene. Ta kopi av loggene, for de blir overskrevet.
4. **Salongen avgjør om det skal meldes.** Fristen til [Datatilsynet](https://www.datatilsynet.no/rettigheter-og-plikter/virksomhetenes-plikter/avvik/) er **72 timer** etter at salongen ble kjent med bruddet, med mindre det er lite trolig at det gir risiko for noen. Du kan melde først og utfylle senere.
5. **Er risikoen høy, skal også de berørte få beskjed.**
6. **Skriv det ned**, også når det ikke meldes: hva, når, hvem det gjelder, følger og tiltak.

## 5. DPIA og personvernombud

Forslag til vurdering, som salongen må ta stilling til:

- **DPIA er trolig ikke nødvendig.** Det er få og enkle opplysninger, kort lagringstid, ingen særlige kategorier, ingen profilering og ingen overvåking i stor skala. Vurder på nytt ved større endringer.
- **Personvernombud er trolig ikke nødvendig.** Salongen er ikke en offentlig virksomhet, og kjernevirksomheten er verken overvåking eller sensitive opplysninger i stor skala.

Beslutning: `[FYLL INN: dato og navn]`

## 6. Før oppstart

- [ ] Databehandleravtale mellom salongen og drifter er signert
- [ ] Drifter har avtaler med leverandørene av server og sikkerhetskopier, og lagrer i EØS
- [ ] Behandlingsgrunnlagene i del 2 er bekreftet
- [ ] «Kontakt for personvern» er fylt ut, og siden `/personvern` er lest og stemmer
- [ ] De ansatte vet hva som lagres om dem, at innlogginger logges med IP-adresse i ett år, og at sensitive opplysninger ikke skal i notatfeltet
- [ ] Kunder som blir lagt i køen av en ansatt, får vite hvor de finner personvernsiden
- [ ] Gjenoppretting fra sikkerhetskopi er testet
