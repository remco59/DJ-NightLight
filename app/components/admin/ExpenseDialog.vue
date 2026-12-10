<script setup lang="ts">
import { todayInAmsterdam } from '~~/shared/dates'
import { costVatRateOf, expenseCategories, expenseCategoryLabels, mileageAmountCents, parseEuroToCents, vatInGrossCents, type ExpenseCategory } from '~~/shared/finance'
import { apiErrorMessage } from '~/utils/api-error'

export type ExpenseRow = {
  id: string
  kind: 'cost' | 'mileage'
  gigId?: string | null
  spentOn: string
  description: string
  category: string
  amountCents: number
  vatCents: number
  kilometers: string | number | null
  kmRateCents: number | null
  billable?: boolean
  billedInvoiceId?: string | null
}

const props = defineProps<{
  /** Fixed gig (on the gig page). Without it the dialog offers a choice of gigs, or none for a general cost. */
  gigId?: string
  gigOptions?: Array<{ id: string, title: string }>
  kmRateCents: number
}>()
const emit = defineEmits<{ saved: [] }>()

const dialog = ref<HTMLDialogElement | null>(null)
const editingId = ref('')
const kind = ref<'cost' | 'mileage'>('cost')
const form = reactive({ spentOn: '', description: '', category: 'overig' as ExpenseCategory, amount: '', vatRate: '', vat: '', kilometers: '', rate: '', gigId: '', billable: false })
const billedInvoiceId = ref<string | null>(null)
const busy = ref(false)
const error = ref('')
// Working the kilometres out from a route by car. The result only fills in the form: it can still be changed.
const route = reactive({ from: '', to: '', roundTrip: true, busy: false, result: '', error: '' })

function euro(cents: number) { return (cents / 100).toFixed(2).replace('.', ',') }
function money(cents: number) { return new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR' }).format(cents / 100) }

function show(expense?: ExpenseRow) {
  error.value = ''
  editingId.value = expense?.id ?? ''
  kind.value = expense?.kind ?? 'cost'
  Object.assign(form, {
    spentOn: expense?.spentOn ?? todayInAmsterdam(),
    description: expense && !(expense.kind === 'mileage' && expense.description === 'Kilometers') ? expense.description : '',
    category: (expense && expenseCategories.includes(expense.category as ExpenseCategory) ? expense.category : 'overig') as ExpenseCategory,
    amount: expense?.kind === 'cost' ? euro(expense.amountCents) : '',
    // A new cost has no rate yet: it has to be chosen. A saved one shows the rate its VAT amount matches.
    vatRate: expense?.kind === 'cost' ? String(costVatRateOf(expense)) : '',
    vat: expense?.kind === 'cost' ? euro(expense.vatCents) : '',
    kilometers: expense?.kind === 'mileage' && expense.kilometers !== null ? String(Number(expense.kilometers)).replace('.', ',') : '',
    rate: euro(expense?.kmRateCents ?? props.kmRateCents),
    gigId: expense?.gigId ?? props.gigId ?? '',
    billable: expense?.billable ?? false,
  })
  billedInvoiceId.value = expense?.billedInvoiceId ?? null
  Object.assign(route, { from: '', to: '', roundTrip: true, busy: false, result: '', error: '' })
  dialog.value?.showModal()
}
defineExpose({ show })

const kilometers = computed(() => Number(form.kilometers.replace(',', '.')))
const rateCents = computed(() => parseEuroToCents(form.rate))
const grossCents = computed(() => parseEuroToCents(form.amount))
const customVat = computed(() => form.vatRate === 'custom')
/** The VAT amount that follows from the chosen rate, or the typed amount for `custom`. */
const vatCents = computed(() => {
  if (form.vatRate === '') return null
  if (customVat.value) return form.vat.trim() ? parseEuroToCents(form.vat) : 0
  return grossCents.value === null ? null : vatInGrossCents(grossCents.value, Number(form.vatRate))
})
const vatSummary = computed(() => {
  if (form.vatRate === '' || customVat.value || vatCents.value === null || grossCents.value === null) return ''
  return `Btw: ${money(vatCents.value)} · excl. btw: ${money(grossCents.value - vatCents.value)}`
})
const tripCents = computed(() => Number.isFinite(kilometers.value) && kilometers.value > 0 && rateCents.value !== null ? mileageAmountCents(kilometers.value, rateCents.value) : null)

async function calculateRoute() {
  route.error = ''
  route.result = ''
  const gigId = props.gigId || form.gigId || null
  if (!gigId && !route.to.trim()) { route.error = 'Kies een gig of vul een bestemming in.'; return }
  route.busy = true
  try {
    const result = await $fetch<{ from: { found: string }, to: { found: string }, oneWayKm: number, kilometers: number, description: string }>('/api/admin/mileage/route', {
      method: 'POST',
      body: { gigId, from: route.from.trim() || undefined, to: route.to.trim() || undefined, roundTrip: route.roundTrip },
    })
    form.kilometers = String(result.kilometers).replace('.', ',')
    if (!form.description.trim()) form.description = result.description
    const km = (value: number) => String(value).replace('.', ',')
    route.result = `${result.from.found} → ${result.to.found}: ${km(result.oneWayKm)} km enkele reis${route.roundTrip ? `, ${km(result.kilometers)} km heen en terug` : ''}.`
  }
  catch (failure: unknown) { route.error = apiErrorMessage(failure, 'De route kon niet worden berekend. Vul de kilometers zelf in.') }
  finally { route.busy = false }
}

async function save() {
  error.value = ''
  const gigId = props.gigId || form.gigId || null
  let body: Record<string, unknown>
  if (kind.value === 'mileage') {
    if (!Number.isFinite(kilometers.value) || kilometers.value <= 0) { error.value = 'Vul het aantal kilometers in.'; return }
    if (rateCents.value === null) { error.value = 'Vul een geldig tarief per kilometer in.'; return }
    body = { kind: 'mileage', gigId, spentOn: form.spentOn, description: form.description, kilometers: kilometers.value, kmRateCents: rateCents.value, billable: form.billable }
  }
  else {
    const amountCents = parseEuroToCents(form.amount)
    if (amountCents === null) { error.value = 'Vul een geldig bedrag in, bijvoorbeeld 24,50.'; return }
    if (form.vatRate === '') { error.value = 'Kies het btw-tarief. Kies 0% als er geen btw op zit.'; return }
    if (vatCents.value === null) { error.value = 'Vul een geldig btw-bedrag in.'; return }
    if (vatCents.value > amountCents) { error.value = 'Het btw-bedrag kan niet hoger zijn dan het totaal.'; return }
    body = { kind: 'cost', gigId, spentOn: form.spentOn, description: form.description, category: form.category, amountCents, vatCents: vatCents.value, billable: form.billable }
  }
  busy.value = true
  try {
    await $fetch(editingId.value ? `/api/admin/expenses/${editingId.value}` : '/api/admin/expenses', { method: editingId.value ? 'PUT' : 'POST', body })
    dialog.value?.close()
    emit('saved')
  }
  catch (failure: unknown) { error.value = apiErrorMessage(failure, 'Opslaan is niet gelukt.') }
  finally { busy.value = false }
}

const confirmAction = useConfirm()
async function remove() {
  if (!editingId.value) return
  dialog.value?.close()
  if (!(await confirmAction({ title: 'Deze post verwijderen?', body: 'Dit kan niet ongedaan worden gemaakt.', confirmLabel: 'Verwijderen', tone: 'danger' }))) { dialog.value?.showModal(); return }
  busy.value = true
  try {
    await $fetch(`/api/admin/expenses/${editingId.value}`, { method: 'DELETE' })
    emit('saved')
  }
  catch (failure: unknown) { error.value = apiErrorMessage(failure, 'Verwijderen is niet gelukt.'); dialog.value?.showModal() }
  finally { busy.value = false }
}
</script>

<template>
  <dialog ref="dialog" class="expense-dialog" aria-labelledby="expense-title">
    <form @submit.prevent="save">
      <h2 id="expense-title">{{ editingId ? 'Post wijzigen' : 'Kosten of kilometers toevoegen' }}</h2>

      <div class="kind" role="radiogroup" aria-label="Soort">
        <button type="button" role="radio" :aria-checked="kind === 'cost'" @click="kind = 'cost'"><Icon name="lucide:receipt" aria-hidden="true" />Kosten</button>
        <button type="button" role="radio" :aria-checked="kind === 'mileage'" @click="kind = 'mileage'"><Icon name="lucide:car" aria-hidden="true" />Kilometers</button>
      </div>

      <div class="grid">
        <label>Datum<input v-model="form.spentOn" type="date" required></label>
        <label v-if="!gigId">
          Gig <small>optioneel</small>
          <select v-model="form.gigId">
            <option value="">Geen gig (algemene post)</option>
            <option v-for="gig in gigOptions || []" :key="gig.id" :value="gig.id">{{ gig.title }}</option>
          </select>
        </label>

        <template v-if="kind === 'cost'">
          <label class="wide">Omschrijving<input v-model="form.description" required maxlength="300" placeholder="Bijvoorbeeld: huur lichtset"></label>
          <label>
            Categorie
            <select v-model="form.category"><option v-for="category in expenseCategories" :key="category" :value="category">{{ expenseCategoryLabels[category] }}</option></select>
          </label>
          <label>Bedrag incl. btw (€)<input v-model="form.amount" required inputmode="decimal" placeholder="0,00"></label>
          <label>
            Btw-tarief
            <select v-model="form.vatRate" required>
              <option value="" disabled>Kies een tarief</option>
              <option value="2100">21% (hoog tarief)</option>
              <option value="900">9% (laag tarief, o.a. OV en taxi)</option>
              <option value="0">0% (geen btw op deze kosten)</option>
              <option value="custom">Ander bedrag invullen</option>
            </select>
          </label>
          <label v-if="customVat">Waarvan btw (€)<input v-model="form.vat" inputmode="decimal" placeholder="0,00"></label>
          <p v-if="vatSummary" class="trip-total wide" aria-live="polite">{{ vatSummary }}</p>
        </template>

        <template v-else>
          <label class="wide">Omschrijving <small>optioneel</small><input v-model="form.description" maxlength="300" placeholder="Bijvoorbeeld: heen en terug naar Zwolle"></label>
          <details class="route wide" :open="!editingId">
            <summary><Icon name="lucide:route" aria-hidden="true" />Route berekenen met de auto</summary>
            <div class="route-grid">
              <label>Van <small>leeg = bedrijfsadres</small><input v-model="route.from" maxlength="500" placeholder="Bedrijfsadres"></label>
              <label>Naar <small>{{ gigId || form.gigId ? 'leeg = locatie van de gig' : 'adres of plaats' }}</small><input v-model="route.to" maxlength="500" :placeholder="gigId || form.gigId ? 'Locatie van de gig' : 'Straat 1, Plaats'"></label>
              <label class="check"><input v-model="route.roundTrip" type="checkbox"> Heen en terug</label>
              <button type="button" class="secondary" :disabled="route.busy" @click="calculateRoute">{{ route.busy ? 'Berekenen…' : 'Bereken kilometers' }}</button>
            </div>
            <p v-if="route.result" class="hint" role="status">{{ route.result }} Je kunt het aantal hieronder nog aanpassen.</p>
            <p v-if="route.error" class="error" role="alert">{{ route.error }}</p>
          </details>
          <label>Kilometers<input v-model="form.kilometers" required inputmode="decimal" placeholder="0"></label>
          <label>Tarief per km (€)<input v-model="form.rate" required inputmode="decimal"></label>
          <p class="trip-total wide" aria-live="polite">{{ tripCents === null ? 'Vul de kilometers in' : `Vergoeding: ${money(tripCents)}` }}</p>
        </template>
        <div v-if="gigId || form.gigId" class="wide billable">
          <label class="check"><input v-model="form.billable" type="checkbox"> Doorberekenen aan de klant</label>
          <p v-if="billedInvoiceId" class="hint">Staat al op een factuur. Een latere wijziging past die factuur niet aan.</p>
          <p v-else class="hint">Komt als aparte regel op de factuur van deze gig, zodra je de factuur aanmaakt.</p>
        </div>
      </div>

      <p v-if="error" class="error" role="alert">{{ error }}</p>
      <div class="actions">
        <button v-if="editingId" type="button" class="danger-text" :disabled="busy" @click="remove">Verwijderen</button>
        <span class="spacer" />
        <button type="button" class="secondary" :disabled="busy" @click="dialog?.close()">Annuleren</button>
        <button class="primary" :disabled="busy">{{ busy ? 'Opslaan…' : 'Opslaan' }}</button>
      </div>
    </form>
  </dialog>
</template>

<style scoped>
.expense-dialog { width: min(34rem, calc(100% - 2rem)); padding: 1.4rem; border: 1px solid #37313d; border-radius: 1rem; background: #141119; color: var(--text); }
.expense-dialog::backdrop { background: rgba(5, 4, 7, .72); }
h2 { margin: 0 0 1rem; font-size: 1.3rem; }
.kind { display: grid; grid-template-columns: 1fr 1fr; gap: .4rem; margin-bottom: 1rem; padding: .25rem; border: 1px solid var(--border-strong); border-radius: .85rem; }
.kind button { display: inline-flex; align-items: center; justify-content: center; gap: .45rem; min-height: 2.75rem; border: 0; border-radius: .65rem; background: transparent; color: var(--text-muted); font-weight: 700; cursor: pointer; }
.kind button[aria-checked="true"] { background: var(--button-secondary-bg); color: var(--text); }
.grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .85rem; }
.wide { grid-column: 1 / -1; }
label { display: grid; gap: .35rem; color: #c9c3ce; font-size: .8rem; font-weight: 650; }
label small { color: var(--text-subtle); font-weight: 500; }
input, select { width: 100%; min-height: 2.75rem; padding: .6rem .75rem; border: 1px solid var(--border-strong); border-radius: .65rem; background: var(--surface-input); color: var(--text); }
.trip-total { margin: 0; padding: .7rem .85rem; border: 1px solid var(--border-strong); border-radius: .7rem; background: var(--surface-card); font-weight: 700; }
.route { display: grid; gap: .6rem; padding: .7rem .85rem; border: 1px solid var(--border-strong); border-radius: .7rem; }
.route summary { display: inline-flex; align-items: center; gap: .45rem; font-weight: 700; cursor: pointer; }
.route-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .65rem; align-items: center; margin-top: .6rem; }
.route .error { margin: 0; }
.billable { display: grid; gap: .3rem; padding: .7rem .85rem; border: 1px solid var(--border-strong); border-radius: .7rem; }
.check { display: flex; align-items: center; gap: .6rem; color: var(--text); font-size: .9rem; }
.check input { width: 1.25rem; min-height: 0; height: 1.25rem; }
.hint { margin: 0; color: var(--text-muted); font-size: .8rem; }
.error { margin: .9rem 0 0; color: #ffb3bf; }
.actions { display: flex; align-items: center; gap: .6rem; margin-top: 1.25rem; }
.spacer { flex: 1; }
.primary, .secondary { min-height: 2.75rem; padding: .5rem 1.1rem; border: 1px solid transparent; border-radius: .7rem; font-weight: 800; cursor: pointer; }
.primary { background: var(--button-primary-bg); color: var(--button-primary-fg); box-shadow: var(--button-primary-glow); }
.secondary { border-color: var(--border-strong); background: var(--button-secondary-bg); color: var(--button-secondary-fg); }
.danger-text { min-height: 2.75rem; border: 0; background: none; color: #f3a7b2; font-weight: 700; cursor: pointer; }
button:disabled { opacity: .5; cursor: not-allowed; }
@media (max-width: 560px) { .grid, .route-grid { grid-template-columns: 1fr; } }
</style>
