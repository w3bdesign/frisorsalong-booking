<template>
  <article class="max-w-2xl mx-auto py-6 space-y-6 text-gray-700">
    <h1 class="heading-1 text-gradient text-center">Personvern</h1>

    <section aria-labelledby="privacy-what" class="card space-y-3">
      <h2 id="privacy-what" class="text-xl font-bold text-gray-900">Hva vi lagrer</h2>
      <p>
        Når du stiller deg i køen, lagrer vi fornavnet ditt, telefonnummeret hvis du oppgir det,
        tjenesten du valgte og når du kom. Telefonnummeret er frivillig. De ansatte kan også skrive
        et kort notat om bestillingen.
      </p>
      <p>
        Vi bruker IP-adressen din til å stoppe misbruk av tjenesten. Den lagres ikke sammen med
        bestillingen, men kan havne i en feillogg som overskrives etter hvert.
      </p>
    </section>

    <section aria-labelledby="privacy-why" class="card space-y-3">
      <h2 id="privacy-why" class="text-xl font-bold text-gray-900">Hvorfor</h2>
      <p>
        Vi bruker opplysningene bare til å holde orden på køen: å vise plassen din, rope deg opp og
        nå deg hvis noe endrer seg. Fornavnet vises på skjermen i salongen og i den åpne køoversikten
        på nettstedet. Vi bruker ikke opplysningene til markedsføring.
      </p>
      <p>
        Grunnlaget er avtalen om plass i køen (personvernforordningen artikkel 6 nr. 1 bokstav b).
        For IP-adresser er det vår berettigede interesse i å stoppe misbruk (bokstav f).
      </p>
    </section>

    <section aria-labelledby="privacy-who" class="card space-y-3">
      <h2 id="privacy-who" class="text-xl font-bold text-gray-900">Hvem som får se dem</h2>
      <p>
        De ansatte i salongen, og leverandørene som drifter systemet og lagrer sikkerhetskopier for
        oss. Leverandørene kan bare bruke opplysningene på vegne av salongen. Vi selger dem ikke.
      </p>
    </section>

    <section aria-labelledby="privacy-how-long" class="card space-y-3">
      <h2 id="privacy-how-long" class="text-xl font-bold text-gray-900">Hvor lenge</h2>
      <p>
        Etter 30 dager sletter vi navnet, telefonnummeret og notatene automatisk. De kan ligge i
        sikkerhetskopier i opptil 16 dager til. Vi beholder bare
        opplysninger uten navn, som hvilken tjeneste som ble utført og når, til regnskap og
        statistikk.
      </p>
    </section>

    <section aria-labelledby="privacy-rights" class="card space-y-3">
      <h2 id="privacy-rights" class="text-xl font-bold text-gray-900">Dine rettigheter</h2>
      <p>
        Salongen er behandlingsansvarlig. Du kan be om å få se, rette, slette eller få utlevert
        opplysningene om deg, og be oss begrense bruken. Du kan også protestere mot at vi bruker
        IP-adressen din. Vi svarer innen en måned.
      </p>
      <p data-test="privacy-contact">
        <template v-if="contact">Kontakt: {{ contact }}</template>
        <template v-else>Spør i salongen.</template>
      </p>
      <p>
        Mener du at vi behandler opplysningene feil, kan du klage til
        <a href="https://www.datatilsynet.no/" class="text-primary-700 underline">Datatilsynet</a>.
      </p>
    </section>

    <div class="text-center">
      <router-link to="/" class="btn-secondary">Tilbake til forsiden</router-link>
    </div>
  </article>
</template>

<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useShopStatusStore } from '../stores/shop-status'

const store = useShopStatusStore()
/** Empty until loaded, when loading fails, and when the salon has not filled it in. */
const contact = computed(() => store.status?.privacyContact)

onMounted(store.fetchStatus)
</script>
