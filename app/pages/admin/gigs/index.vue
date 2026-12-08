<script setup lang="ts">
import type { Ref } from 'vue'
import { gigEndFromDuration } from '~~/shared/gig-duration'
import { nightDate, nightNote } from '~~/shared/night-date'
import { leadFollowUp } from '~~/shared/lead-followup'
import { apiErrorMessage } from '~/utils/api-error'
import { gigStatusLabels, labelFor } from '~~/shared/labels'

definePageMeta({ layout: 'admin' })
const route = useRoute()
const { user } = useUserSession()
const online = useOnline()
const canManageGigs = computed(() => user.value?.role === 'owner' || user.value?.role === 'manager')
const removalNotice = computed(() => route.query.removed === 'archive'
  ? 'Gig gearchiveerd omdat er financiële gegevens aan gekoppeld zijn. De factuur- en betaalgeschiedenis is bewaard.'
  : route.query.removed === 'delete' ? 'Gig definitief verwijderd.' : '')

type ClientOption = { id:string; type:'person'|'company'; firstName:string|null; lastName:string|null; companyName:string|null }
type VenueOption = { id:string; name:string; city:string|null }
type DjOption = { id:string; name:string; email:string }
type GigRow = {
  id:string; title:string; eventType:string|null; status:'lead'|'booked'|'declined'|'cancelled';
  startsAt:string|null; endsAt:string|null; fee:string|null; currency:string; publicVisibility:boolean;
  clientId:string|null; venueId:string|null; clientFirstName:string|null; clientLastName:string|null;
  clientCompanyName:string|null; venueName:string|null; venueCity:string|null; assignedUserId:string|null;
  createdAt:string; lastContactedAt:string|null; followUpAt:string|null
}
type GigListResponse = { gigs:GigRow[]; options:{clients:ClientOption[];venues:VenueOption[];djs:DjOption[];eventTypes:string[]} }

const gigStatuses=['lead','booked','declined','cancelled'] as const
const initialStatus=gigStatuses.find(value=>value===route.query.status)??''
const emptyFilters={search:'',status:'',timing:'',eventType:'',public:'',clientId:'',venueId:'',assignedUserId:'',startDate:'',endDate:''}
// Filters and sorting are remembered in a cookie so they survive a reload (and work during SSR).
const saved=useCookie<{filters?:Partial<typeof emptyFilters>;sort?:string}>('admin-gig-filters',{maxAge:60*60*24*365,sameSite:'lax',default:()=>({})})
const savedFilters=Object.fromEntries(Object.entries(saved.value?.filters??{}).filter(([key,value])=>key in emptyFilters&&typeof value==='string'))
const filters=reactive({...emptyFilters,...savedFilters,...(initialStatus?{status:initialStatus as string}:{})})
const statusTabs=[{value:'',label:'Alle'},{value:'lead',label:'Leads'},{value:'booked',label:'Geboekt'},{value:'declined',label:'Afgewezen'},{value:'cancelled',label:'Geannuleerd'}]
const showAdvancedFilters=ref(false)
const dateMode=ref(filters.timing||(filters.startDate||filters.endDate?'custom':''))
const sort=ref<'date_desc'|'date_asc'>(saved.value?.sort==='date_desc'?'date_desc':'date_asc')
watch([filters,sort],()=>{saved.value={filters:{...filters},sort:sort.value}},{deep:true})
const showCreate=ref(route.query.new==='1')
const saving=ref(false)
const formError=ref('')
const form=reactive({
  title:'',eventType:'',clientId:'',venueId:'',assignedUserId:'',status:'lead' as GigRow['status'],
  startsAt:'',durationHours:'4',loadInAt:'',fee:'',currency:'EUR',source:'',
  publicVisibility:false,publicTitle:'',publicDescription:'',internalNotes:''
})

// Warns, without blocking, when the new gig overlaps another one.
const {conflicts}=useGigConflicts(()=>({startsAt:iso(form.startsAt),endsAt:gigEndFromDuration(form.startsAt,form.durationHours)?.toISOString()||null,loadInAt:iso(form.loadInAt)}))
const clientSearch=ref('')
const venueSearch=ref('')
const clientPickerOpen=ref(false)
const venuePickerOpen=ref(false)
const showClientCreate=ref(false)
const showVenueCreate=ref(false)
const clientSaving=ref(false)
const venueSaving=ref(false)
const clientError=ref('')
const venueError=ref('')
const newClient=reactive({type:'person' as 'person'|'company',firstName:'',lastName:'',companyName:'',email:'',phone:''})
const newVenue=reactive({name:'',city:'',address:''})

watch(dateMode,value=>{
  if(value==='custom')filters.timing=''
  else{
    filters.timing=value
    filters.startDate=''
    filters.endDate=''
  }
})

const query=computed(()=>({
  ...Object.fromEntries(Object.entries(filters).filter(([,value])=>value!=='')),
  sort:sort.value,
}))
const {data,status,refresh}=await useFetch<GigListResponse>('/api/admin/gigs',{query})

const activeAdvancedCount=computed(()=>[
  filters.eventType,
  filters.public,
  filters.clientId,
  filters.venueId,
  canManageGigs.value?filters.assignedUserId:'',
].filter(Boolean).length)
const hasActiveFilters=computed(()=>Object.values(filters).some(Boolean))
const dateFilterLabel=computed(()=>{
  if(filters.timing==='upcoming')return 'Datum: Aankomend'
  if(filters.timing==='past')return 'Datum: Verleden'
  if(filters.startDate||filters.endDate)return `Datum: ${filters.startDate||'Elke'} – ${filters.endDate||'Elke'}`
  return ''
})

function clientName(client:ClientOption){return client.companyName||[client.firstName,client.lastName].filter(Boolean).join(' ')||'Naamloze klant'}
function venueName(venue:VenueOption){return venue.city?`${venue.name} — ${venue.city}`:venue.name}
function rowClient(gig:GigRow){return gig.clientCompanyName||[gig.clientFirstName,gig.clientLastName].filter(Boolean).join(' ')||'Geen klant'}
function followUpState(gig:GigRow){return gig.status==='lead'?leadFollowUp(gig)?.state:undefined}
function formatTime(value:string|null){return value?new Intl.DateTimeFormat('nl-NL',{hour:'2-digit',minute:'2-digit'}).format(new Date(value)):'—'}
function money(value:string|null,currency:string){return value?new Intl.NumberFormat('nl-NL',{style:'currency',currency}).format(Number(value)):'—'}
function iso(value:string){return value?new Date(value).toISOString():null}
function normalize(value:string){return value.trim().toLocaleLowerCase()}
function statusLabel(value:string){return labelFor(gigStatusLabels,value)}
function selectedClientLabel(){const client=data.value?.options.clients.find(item=>item.id===filters.clientId);return client?clientName(client):'Klant'}
function selectedVenueLabel(){return data.value?.options.venues.find(item=>item.id===filters.venueId)?.name||'Locatie'}
function selectedDjLabel(){return data.value?.options.djs.find(item=>item.id===filters.assignedUserId)?.name||'DJ'}
function clearDateFilter(){dateMode.value='';filters.timing='';filters.startDate='';filters.endDate=''}
function clearAllFilters(){
  Object.assign(filters,{search:'',status:'',timing:'',eventType:'',public:'',clientId:'',venueId:'',assignedUserId:'',startDate:'',endDate:''})
  dateMode.value=''
}

const filteredClients=computed(()=>{
  const needle=normalize(clientSearch.value)
  const clients=data.value?.options.clients||[]
  if(!needle)return clients
  return clients.filter(client=>normalize(clientName(client)).includes(needle))
})
const filteredVenues=computed(()=>{
  const needle=normalize(venueSearch.value)
  const venues=data.value?.options.venues||[]
  if(!needle)return venues
  return venues.filter(venue=>normalize(venueName(venue)).includes(needle))
})

function openCreate(){showCreate.value=true}
const createDialog=ref<HTMLElement|null>(null)
useFocusTrap(createDialog,computed(()=>showCreate.value&&canManageGigs.value))
async function closeCreate(){
  showCreate.value=false
  clientPickerOpen.value=false
  venuePickerOpen.value=false
  showClientCreate.value=false
  showVenueCreate.value=false
  if(route.query.new==='1'){
    const nextQuery={...route.query}
    delete nextQuery.new
    await navigateTo({path:route.path,query:nextQuery},{replace:true})
  }
}
const clientInput=ref<HTMLInputElement|null>(null)
const venueInput=ref<HTMLInputElement|null>(null)
const clientCreatePanel=ref<HTMLElement|null>(null)
const venueCreatePanel=ref<HTMLElement|null>(null)
const clientActive=ref(0)
const venueActive=ref(0)
// Typing a name that isn't selected yet offers "Create …" as the first option.
const clientCanCreate=computed(()=>!form.clientId&&!!clientSearch.value.trim())
const venueCanCreate=computed(()=>!form.venueId&&!!venueSearch.value.trim())
const clientOffset=computed(()=>clientCanCreate.value?1:0)
const venueOffset=computed(()=>venueCanCreate.value?1:0)

// Enter picks the first match when there is one, otherwise it creates a new record.
function defaultActive(canCreate:boolean,matches:number){return canCreate&&matches?1:0}
function resetClientActive(){clientActive.value=defaultActive(clientCanCreate.value,filteredClients.value.length)}
function resetVenueActive(){venueActive.value=defaultActive(venueCanCreate.value,filteredVenues.value.length)}
function openClientPicker(){clientPickerOpen.value=true;resetClientActive()}
function openVenuePicker(){venuePickerOpen.value=true;resetVenueActive()}
function onClientInput(){form.clientId='';openClientPicker()}
function onVenueInput(){form.venueId='';openVenuePicker()}

function onPickerKeydown(event:KeyboardEvent,open:Ref<boolean>,active:Ref<number>,total:number,choose:(index:number)=>void,listId:string,reset:()=>void){
  if(event.key==='ArrowDown'||event.key==='ArrowUp'){
    event.preventDefault()
    if(!open.value){open.value=true;reset();return}
    if(!total)return
    active.value=(active.value+(event.key==='ArrowDown'?1:-1)+total)%total
    nextTick(()=>document.getElementById(`${listId}-${active.value}`)?.scrollIntoView({block:'nearest'}))
  }else if(event.key==='Enter'&&open.value){
    event.preventDefault()
    if(total)choose(active.value)
  }else if(event.key==='Escape'&&open.value){
    event.preventDefault()
    event.stopPropagation()
    open.value=false
  }
}
function chooseClient(index:number){
  if(clientCanCreate.value&&index===0)return startClientCreate()
  const client=filteredClients.value[index-clientOffset.value]
  if(client)selectClient(client)
}
function chooseVenue(index:number){
  if(venueCanCreate.value&&index===0)return startVenueCreate()
  const venue=filteredVenues.value[index-venueOffset.value]
  if(venue)selectVenue(venue)
}
function onClientKeydown(event:KeyboardEvent){
  onPickerKeydown(event,clientPickerOpen,clientActive,clientOffset.value+filteredClients.value.length,chooseClient,'gig-client-options',resetClientActive)
}
function onVenueKeydown(event:KeyboardEvent){
  onPickerKeydown(event,venuePickerOpen,venueActive,venueOffset.value+filteredVenues.value.length,chooseVenue,'gig-venue-options',resetVenueActive)
}

function selectClient(client:ClientOption){
  form.clientId=client.id
  clientSearch.value=clientName(client)
  clientPickerOpen.value=false
  showClientCreate.value=false
}
function clearClient(){
  form.clientId=''
  clientSearch.value=''
  clientInput.value?.focus()
  openClientPicker()
}
function selectVenue(venue:VenueOption){
  form.venueId=venue.id
  venueSearch.value=venueName(venue)
  venuePickerOpen.value=false
  showVenueCreate.value=false
}
function clearVenue(){
  form.venueId=''
  venueSearch.value=''
  venueInput.value?.focus()
  openVenuePicker()
}

function startClientCreate(){
  const name=clientSearch.value.trim()
  const [firstName='',...lastName]=name.split(/\s+/)
  // Prefill both shapes so switching the type keeps the typed name.
  Object.assign(newClient,{type:'person',firstName,lastName:lastName.join(' '),companyName:name,email:'',phone:''})
  clientError.value=''
  clientPickerOpen.value=false
  showClientCreate.value=true
  nextTick(()=>clientCreatePanel.value?.querySelector<HTMLInputElement>('input[type=email]')?.focus())
}
function startVenueCreate(){
  Object.assign(newVenue,{name:venueSearch.value.trim(),city:'',address:''})
  venueError.value=''
  venuePickerOpen.value=false
  showVenueCreate.value=true
  nextTick(()=>venueCreatePanel.value?.querySelector<HTMLInputElement>('input[name=city]')?.focus())
}
function cancelClientCreate(){showClientCreate.value=false;clientInput.value?.focus()}
function cancelVenueCreate(){showVenueCreate.value=false;venueInput.value?.focus()}
// Enter inside the inline create panel creates the record instead of submitting the gig.
function onCreatePanelEnter(event:KeyboardEvent,create:()=>void){
  if((event.target as HTMLElement).tagName!=='INPUT')return
  event.preventDefault()
  create()
}

async function createClient(){
  if(clientSaving.value)return
  clientSaving.value=true
  clientError.value=''
  try{
    const body=newClient.type==='company'?{...newClient,firstName:'',lastName:''}:{...newClient,companyName:''}
    const result=await $fetch<{client:ClientOption}>('/api/admin/clients',{method:'POST',body})
    await refresh()
    selectClient(result.client)
    Object.assign(newClient,{type:'person',firstName:'',lastName:'',companyName:'',email:'',phone:''})
  }catch(error:unknown){clientError.value=apiErrorMessage(error,'Klant aanmaken is niet gelukt.')}
  finally{clientSaving.value=false}
}

async function createVenue(){
  if(venueSaving.value)return
  venueSaving.value=true
  venueError.value=''
  try{
    const result=await $fetch<{venue:VenueOption}>('/api/admin/venues',{method:'POST',body:newVenue})
    await refresh()
    selectVenue(result.venue)
    Object.assign(newVenue,{name:'',city:'',address:''})
  }catch(error:unknown){venueError.value=apiErrorMessage(error,'Locatie aanmaken is niet gelukt.')}
  finally{venueSaving.value=false}
}

async function createGig(){
  saving.value=true
  formError.value=''
  try{
    const endsAt=gigEndFromDuration(form.startsAt,form.durationHours)
    const result=await $fetch<{gig:{id:string}}>('/api/admin/gigs',{method:'POST',body:{
      ...form,
      durationHours:undefined,
      clientId:form.clientId||null,venueId:form.venueId||null,assignedUserId:form.assignedUserId||null,
      startsAt:iso(form.startsAt),endsAt:endsAt?.toISOString()||null,loadInAt:iso(form.loadInAt),
      fee:form.fee||null,contacts:[],timeline:[],
    }})
    await refresh()
    await navigateTo(`/admin/gigs/${result.gig.id}`)
  }catch(error:unknown){formError.value=apiErrorMessage(error,'Gig aanmaken is niet gelukt.')}
  finally{saving.value=false}
}

// Time-aware list: land on the running gig, else the next one, else the most recent.
type ReferenceKind='now'|'next'|'last'
const DEFAULT_GIG_MS=4*60*60*1000
const listEl=ref<HTMLElement|null>(null)
const reference=ref<{id:string;kind:ReferenceKind}|null>(null)
let scrolledKey=''

function findReference(gigs:GigRow[],now:number):{id:string;kind:ReferenceKind}|null{
  const dated=gigs.filter(gig=>gig.startsAt).map(gig=>{
    const start=new Date(gig.startsAt as string).getTime()
    const end=gig.endsAt?new Date(gig.endsAt).getTime():start+DEFAULT_GIG_MS
    return {id:gig.id,start,end}
  }).filter(item=>Number.isFinite(item.start))
  const running=dated.filter(item=>item.start<=now&&now<item.end).sort((a,b)=>b.start-a.start)[0]
  if(running)return {id:running.id,kind:'now'}
  const next=dated.filter(item=>item.start>now).sort((a,b)=>a.start-b.start)[0]
  if(next)return {id:next.id,kind:'next'}
  const last=dated.sort((a,b)=>b.start-a.start)[0]
  return last?{id:last.id,kind:'last'}:null
}
function referenceBadge(id:string){
  if(reference.value?.id!==id)return ''
  return reference.value.kind==='now'?'Nu bezig':reference.value.kind==='next'?'Volgende':'Laatste'
}

// One continuous list: a plain heading per month (also for empty months in between), then that month's gigs.
type ListItem={type:'month';key:string;label:string;count:number}|{type:'gig';key:string;gig:GigRow}
function monthKey(date:Date){return date.getFullYear()*12+date.getMonth()}
const monthFormat=new Intl.DateTimeFormat('nl-NL',{month:'long',year:'numeric'})
const listItems=computed<ListItem[]>(()=>{
  const gigs=data.value?.gigs||[]
  const byMonth=new Map<number,GigRow[]>()
  const undated:GigRow[]=[]
  for(const gig of gigs){
    // A gig after midnight on the 1st still belongs to the month before.
    const date=gig.startsAt?nightDate(gig.startsAt):null
    if(!date||Number.isNaN(date.getTime())){undated.push(gig);continue}
    const key=monthKey(date)
    byMonth.set(key,[...(byMonth.get(key)||[]),gig])
  }
  const items:ListItem[]=[]
  const keys=[...byMonth.keys()].sort((a,b)=>sort.value==='date_asc'?a-b:b-a)
  if(keys.length){
    const first=keys[0]!
    const last=keys[keys.length-1]!
    const step=last>=first?1:-1
    for(let key=first;key!==last+step;key+=step){
      const group=byMonth.get(key)||[]
      items.push({type:'month',key:`m-${key}`,label:monthFormat.format(new Date(Math.floor(key/12),key%12,1)),count:group.length})
      for(const gig of group)items.push({type:'gig',key:gig.id,gig})
    }
  }
  if(undated.length){
    items.push({type:'month',key:'m-undated',label:'Datum niet ingesteld',count:undated.length})
    for(const gig of undated)items.push({type:'gig',key:gig.id,gig})
  }
  return items
})
function countLabel(count:number){return `${count} ${count===1?'gig':'gigs'}`}

async function syncReference(){
  if(!import.meta.client)return
  const gigs=data.value?.gigs
  reference.value=gigs?findReference(gigs,Date.now()):null
  await nextTick()
  const el=listEl.value
  // Only auto-scroll on first load or when filters/sorting change, never on a plain refresh.
  const key=JSON.stringify(query.value)
  if(el&&key!==scrolledKey){
    scrolledKey=key
    const row=reference.value?el.querySelector<HTMLElement>(`[data-gig-id="${reference.value.id}"]`):null
    // Keep the month heading in view when the highlighted gig is the first of its month.
    const previous=row?.previousElementSibling
    const anchor=previous?.classList.contains('month-heading')?previous:row
    el.scrollTop=anchor?Math.max(0,el.scrollTop+anchor.getBoundingClientRect().top-el.getBoundingClientRect().top):0
  }
}
onMounted(syncReference)
watch(data,syncReference)

watch(()=>route.query.new,value=>{if(value==='1')showCreate.value=true})
useSeoMeta({title:'Gigs — DJ NightLight',robots:'noindex, nofollow'})
</script>

<template>
  <div class="gigs-page">
    <header class="page-header">
      <div><p class="eyebrow">Planning</p><h1>Gigs</h1><p>Leads, boekingen en je complete planning.</p></div>
      <button v-if="canManageGigs" class="with-icon primary" type="button" :disabled="!online" :title="online?undefined:'Nieuwe gigs aanmaken kan alleen online'" @click="openCreate"><Icon name="lucide:plus" aria-hidden="true" />Nieuwe gig</button>
    </header>
    <div v-if="!online&&canManageGigs" class="notice" role="status">Je bent offline: nieuwe gigs aanmaken kan pas weer met verbinding.</div>
    <div v-if="removalNotice" class="notice">{{removalNotice}}</div>

    <Teleport to="body">
      <div v-if="showCreate&&canManageGigs&&online" class="modal-backdrop" @click.self="closeCreate">
        <section ref="createDialog" class="modal-card" role="dialog" aria-modal="true" aria-labelledby="new-gig-title" @keydown.esc="closeCreate">
          <header class="modal-header">
            <div><p class="eyebrow">Nieuwe boeking</p><h2 id="new-gig-title">Gig aanmaken</h2><p>Plan nu de basis. De rest kun je later aanvullen.</p></div>
            <button class="icon-button" type="button" aria-label="Venster voor nieuwe gig sluiten" @click="closeCreate"><Icon name="lucide:x" aria-hidden="true" /></button>
          </header>

          <form class="modal-form" @submit.prevent="createGig">
            <section class="form-section">
              <div class="section-heading"><strong>Basis</strong><span>Wat is de boeking?</span></div>
              <div class="form-grid">
                <label class="wide">Titel<input v-model="form.title" autofocus placeholder="Optioneel: laat leeg om de naam van de locatie te gebruiken"></label>
                <label>Soort evenement<input v-model="form.eventType" placeholder="Bruiloft, club…"></label>
                <label>Status<select v-model="form.status"><option value="lead">Lead</option><option value="booked">Geboekt</option><option value="declined">Afgewezen</option><option value="cancelled">Geannuleerd</option></select></label>
              </div>
            </section>

            <section class="form-section">
              <div class="section-heading"><strong>Klant & locatie</strong><span>Zoek bestaande gegevens of maak ze aan zonder deze gig te verlaten.</span></div>
              <div class="form-grid relation-grid">
                <div class="field">
                  <label class="field-label" for="gig-client-search">Klant</label>
                  <div class="picker">
                    <div class="picker-input-row">
                      <input
                        id="gig-client-search"
                        ref="clientInput"
                        v-model="clientSearch"
                        type="search"
                        role="combobox"
                        aria-autocomplete="list"
                        aria-controls="gig-client-options"
                        :aria-expanded="clientPickerOpen"
                        :aria-activedescendant="clientPickerOpen&&(clientCanCreate||filteredClients.length)?`gig-client-options-${clientActive}`:undefined"
                        autocomplete="off"
                        placeholder="Zoek of maak een klant aan…"
                        @focus="openClientPicker"
                        @blur="clientPickerOpen=false"
                        @input="onClientInput"
                        @keydown="onClientKeydown"
                      >
                      <button v-if="form.clientId" class="text-button" type="button" @click="clearClient">Wissen</button>
                    </div>
                    <div v-if="clientPickerOpen" id="gig-client-options" class="picker-menu" role="listbox">
                      <button v-if="clientCanCreate" id="gig-client-options-0" tabindex="-1" class="picker-option create-option" type="button" role="option" :aria-selected="clientActive===0" :data-active="clientActive===0" @mouseenter="clientActive=0" @mousedown.prevent="startClientCreate">
                        <strong><Icon name="lucide:plus" aria-hidden="true" />“{{clientSearch.trim()}}” aanmaken</strong><span>Nieuwe klant</span>
                      </button>
                      <button v-for="(client,index) in filteredClients" :id="`gig-client-options-${index+clientOffset}`" :key="client.id" tabindex="-1" class="picker-option" type="button" role="option" :aria-selected="clientActive===index+clientOffset" :data-active="clientActive===index+clientOffset" :data-selected="form.clientId===client.id" @mouseenter="clientActive=index+clientOffset" @mousedown.prevent="selectClient(client)">
                        <strong>{{clientName(client)}}</strong><span>{{client.type==='company'?'Bedrijf':'Particulier'}}</span>
                      </button>
                      <div v-if="!clientCanCreate&&!filteredClients.length" class="picker-empty">Begin met typen om een klant toe te voegen.</div>
                    </div>
                  </div>
                  <div v-if="showClientCreate" ref="clientCreatePanel" class="inline-create" @keydown.enter="onCreatePanelEnter($event,createClient)">
                    <div class="inline-create-header"><strong>Nieuwe klant</strong><button class="text-button" type="button" @click="cancelClientCreate">Annuleren</button></div>
                    <div class="compact-grid">
                      <label>Type<select v-model="newClient.type"><option value="person">Particulier</option><option value="company">Bedrijf</option></select></label>
                      <label v-if="newClient.type==='company'">Bedrijfsnaam<input v-model="newClient.companyName" placeholder="Bedrijf"></label>
                      <template v-else><label>Voornaam<input v-model="newClient.firstName"></label><label>Achternaam<input v-model="newClient.lastName"></label></template>
                      <label>E-mail<input v-model="newClient.email" type="email"></label>
                      <label>Telefoon<input v-model="newClient.phone" type="tel"></label>
                    </div>
                    <p v-if="clientError" class="error">{{clientError}}</p>
                    <button class="secondary" type="button" :disabled="clientSaving" @click="createClient">{{clientSaving?'Aanmaken…':'Klant aanmaken & kiezen'}}</button>
                  </div>
                </div>

                <div class="field">
                  <label class="field-label" for="gig-venue-search">Locatie</label>
                  <div class="picker">
                    <div class="picker-input-row">
                      <input
                        id="gig-venue-search"
                        ref="venueInput"
                        v-model="venueSearch"
                        type="search"
                        role="combobox"
                        aria-autocomplete="list"
                        aria-controls="gig-venue-options"
                        :aria-expanded="venuePickerOpen"
                        :aria-activedescendant="venuePickerOpen&&(venueCanCreate||filteredVenues.length)?`gig-venue-options-${venueActive}`:undefined"
                        autocomplete="off"
                        placeholder="Zoek of maak een locatie aan…"
                        @focus="openVenuePicker"
                        @blur="venuePickerOpen=false"
                        @input="onVenueInput"
                        @keydown="onVenueKeydown"
                      >
                      <button v-if="form.venueId" class="text-button" type="button" @click="clearVenue">Wissen</button>
                    </div>
                    <div v-if="venuePickerOpen" id="gig-venue-options" class="picker-menu" role="listbox">
                      <button v-if="venueCanCreate" id="gig-venue-options-0" tabindex="-1" class="picker-option create-option" type="button" role="option" :aria-selected="venueActive===0" :data-active="venueActive===0" @mouseenter="venueActive=0" @mousedown.prevent="startVenueCreate">
                        <strong><Icon name="lucide:plus" aria-hidden="true" />“{{venueSearch.trim()}}” aanmaken</strong><span>Nieuwe locatie</span>
                      </button>
                      <button v-for="(venue,index) in filteredVenues" :id="`gig-venue-options-${index+venueOffset}`" :key="venue.id" tabindex="-1" class="picker-option" type="button" role="option" :aria-selected="venueActive===index+venueOffset" :data-active="venueActive===index+venueOffset" :data-selected="form.venueId===venue.id" @mouseenter="venueActive=index+venueOffset" @mousedown.prevent="selectVenue(venue)">
                        <strong>{{venue.name}}</strong><span>{{venue.city||'Plaats niet ingesteld'}}</span>
                      </button>
                      <div v-if="!venueCanCreate&&!filteredVenues.length" class="picker-empty">Begin met typen om een locatie toe te voegen.</div>
                    </div>
                  </div>
                  <div v-if="showVenueCreate" ref="venueCreatePanel" class="inline-create" @keydown.enter="onCreatePanelEnter($event,createVenue)">
                    <div class="inline-create-header"><strong>Nieuwe locatie</strong><button class="text-button" type="button" @click="cancelVenueCreate">Annuleren</button></div>
                    <div class="compact-grid">
                      <label>Naam<input v-model="newVenue.name" placeholder="Naam van de locatie"></label>
                      <label>Plaats<input v-model="newVenue.city" name="city"></label>
                      <label class="wide">Adres<input v-model="newVenue.address"></label>
                    </div>
                    <p v-if="venueError" class="error">{{venueError}}</p>
                    <button class="secondary" type="button" :disabled="venueSaving" @click="createVenue">{{venueSaving?'Aanmaken…':'Locatie aanmaken & kiezen'}}</button>
                  </div>
                </div>

                <label class="wide">Toegewezen DJ<select v-model="form.assignedUserId"><option value="">Niet toegewezen</option><option v-for="dj in data?.options.djs||[]" :key="dj.id" :value="dj.id">{{dj.name}}</option></select></label>
              </div>
            </section>

            <section class="form-section">
              <div class="section-heading"><strong>Tijden</strong><span>De duur bepaalt automatisch de eindtijd.</span></div>
              <div class="form-grid timing-grid">
                <label>Start<input v-model="form.startsAt" type="datetime-local"></label>
                <label>Duur (uren)<input v-model="form.durationHours" type="number" min="0.25" step="0.25" inputmode="decimal" placeholder="4"></label>
                <label>Opbouw<input v-model="form.loadInAt" type="datetime-local"></label>
              </div>
              <AdminGigConflictWarning :conflicts="conflicts" />
            </section>

            <section class="form-section">
              <div class="section-heading"><strong>Details</strong><span>Optionele commerciële en interne informatie.</span></div>
              <div class="form-grid">
                <label>Gage<input v-model="form.fee" inputmode="decimal" placeholder="750.00"></label>
                <label>Bron<input v-model="form.source" placeholder="Doorverwijzing, website…"></label>
                <label class="checkbox wide"><input v-model="form.publicVisibility" type="checkbox"> Tonen in publieke agenda</label>
                <label class="wide">Interne notities<textarea v-model="form.internalNotes" rows="3"/></label>
              </div>
            </section>

            <p v-if="formError" class="error modal-error">{{formError}}</p>
            <footer class="modal-actions">
              <button class="secondary" type="button" @click="closeCreate">Annuleren</button>
              <button class="primary" type="submit" :disabled="saving">{{saving?'Opslaan…':'Gig aanmaken'}}</button>
            </footer>
          </form>
        </section>
      </div>
    </Teleport>

    <nav class="status-tabs" aria-label="Gigs per status">
      <button v-for="tab in statusTabs" :key="tab.value" type="button" :aria-pressed="filters.status===tab.value" @click="filters.status=tab.value">{{tab.label}}</button>
    </nav>

    <AdminFilterBar
      has-advanced
      :advanced-open="showAdvancedFilters"
      :active-advanced-count="activeAdvancedCount"
      :has-active-filters="hasActiveFilters"
      :results-label="`${data?.gigs.length ?? 0} ${(data?.gigs.length ?? 0) === 1 ? 'resultaat' : 'resultaten'}`"
      @toggle-advanced="showAdvancedFilters = !showAdvancedFilters"
      @clear-all="clearAllFilters"
    >
      <template #primary>
        <input v-model="filters.search" type="search" aria-label="Zoek gigs" placeholder="Zoek gig, klant of locatie…">
        <select v-model="dateMode" aria-label="Datum">
          <option value="">Elke datum</option>
          <option value="upcoming">Aankomend</option>
          <option value="past">Verleden</option>
          <option value="custom">Eigen periode</option>
        </select>
        <input v-if="dateMode==='custom'" v-model="filters.startDate" type="date" aria-label="Vanaf datum">
        <input v-if="dateMode==='custom'" v-model="filters.endDate" type="date" aria-label="Tot datum">
      </template>

      <template #advanced>
        <label>Soort evenement
          <select v-model="filters.eventType">
            <option value="">Alle soorten evenementen</option>
            <option v-for="type in data?.options.eventTypes||[]" :key="type" :value="type">{{type}}</option>
          </select>
        </label>
        <label>Klant
          <select v-model="filters.clientId">
            <option value="">Alle klanten</option>
            <option v-for="client in data?.options.clients||[]" :key="client.id" :value="client.id">{{clientName(client)}}</option>
          </select>
        </label>
        <label>Locatie
          <select v-model="filters.venueId">
            <option value="">Alle locaties</option>
            <option v-for="venue in data?.options.venues||[]" :key="venue.id" :value="venue.id">{{venue.name}}</option>
          </select>
        </label>
        <label>Zichtbaarheid
          <select v-model="filters.public">
            <option value="">Publiek + privé</option>
            <option value="true">Publiek</option>
            <option value="false">Privé</option>
          </select>
        </label>
        <label v-if="canManageGigs">Toegewezen DJ
          <select v-model="filters.assignedUserId">
            <option value="">Alle DJ’s</option>
            <option v-for="dj in data?.options.djs||[]" :key="dj.id" :value="dj.id">{{dj.name}}</option>
          </select>
        </label>
      </template>

      <template #chips>
        <AdminFilterChip v-if="filters.search" :label="`Zoeken: ${filters.search}`" @remove="filters.search=''" />
        <AdminFilterChip v-if="filters.status" :label="`Status: ${statusLabel(filters.status)}`" @remove="filters.status=''" />
        <AdminFilterChip v-if="dateFilterLabel" :label="dateFilterLabel" @remove="clearDateFilter" />
        <AdminFilterChip v-if="filters.eventType" :label="`Soort evenement: ${filters.eventType}`" @remove="filters.eventType=''" />
        <AdminFilterChip v-if="filters.clientId" :label="`Klant: ${selectedClientLabel()}`" @remove="filters.clientId=''" />
        <AdminFilterChip v-if="filters.venueId" :label="`Locatie: ${selectedVenueLabel()}`" @remove="filters.venueId=''" />
        <AdminFilterChip v-if="filters.public" :label="`Zichtbaarheid: ${filters.public==='true'?'Publiek':'Privé'}`" @remove="filters.public=''" />
        <AdminFilterChip v-if="canManageGigs&&filters.assignedUserId" :label="`DJ: ${selectedDjLabel()}`" @remove="filters.assignedUserId=''" />
      </template>

      <template #toolbar>
        <label class="sort-control">
          <span>Sorteren op</span>
          <select v-model="sort" aria-label="Gigs sorteren">
            <option value="date_asc">Aankomend eerst</option>
            <option value="date_desc">Nieuwste eerst</option>
          </select>
        </label>
      </template>
    </AdminFilterBar>

    <div v-if="status==='pending'&&!data" class="empty">Gigs laden…</div>
    <div v-else-if="!data?.gigs.length" class="empty">Geen gigs gevonden met deze filters.</div>
    <div v-else ref="listEl" class="gig-list">
      <template v-for="item in listItems" :key="item.key">
        <h2 v-if="item.type==='month'" class="month-heading"><span class="month-label">{{item.label}}</span><span class="month-rule" aria-hidden="true" /><span class="month-count">{{countLabel(item.count)}}</span></h2>
        <NuxtLink v-else :to="`/admin/gigs/${item.gig.id}`" class="gig-row" :data-gig-id="item.gig.id" :data-reference="reference?.id===item.gig.id?reference.kind:undefined">
          <div class="date"><strong>{{item.gig.startsAt?nightDate(item.gig.startsAt).getDate():'—'}}</strong><span>{{item.gig.startsAt?nightDate(item.gig.startsAt).toLocaleDateString('nl-NL',{month:'short'}).replace('.',''):'n.n.b.'}}</span></div>
          <div class="main">
            <div class="title-line"><strong class="gig-title">{{item.gig.title}}</strong><span v-if="referenceBadge(item.gig.id)" class="reference-badge" :data-kind="reference?.kind"><Icon v-if="reference?.kind==='now'" name="lucide:calendar-clock" aria-hidden="true" />{{referenceBadge(item.gig.id)}}</span></div>
            <span class="meta">{{rowClient(item.gig)}} · {{item.gig.venueName||'Geen locatie'}}</span>
            <div class="chip-line"><AdminStatusChip kind="gig" :status="item.gig.status" /><AdminStatusChip v-if="followUpState(item.gig)" kind="followup" :status="followUpState(item.gig)!" /><span class="dot" aria-hidden="true">•</span><span class="visibility" :data-public="item.gig.publicVisibility">{{item.gig.publicVisibility?'Publiek':'Privé'}}</span></div>
          </div>
          <div class="right"><strong>{{money(item.gig.fee,item.gig.currency)}}</strong><span>{{formatTime(item.gig.startsAt)}}</span><small v-if="nightNote(item.gig.startsAt)" class="night-note">{{nightNote(item.gig.startsAt)}}</small></div>
          <Icon class="chevron" name="lucide:chevron-right" aria-hidden="true" />
        </NuxtLink>
      </template>
    </div>
  </div>
</template>

<style scoped>
.gigs-page{display:flex;flex-direction:column;flex:1 1 auto;width:100%;max-width:1180px;min-height:0;margin-inline:auto}.gigs-page>*{flex:none}.gigs-page>.gig-list{flex:1 1 0}.status-tabs{display:flex;gap:.35rem;margin-bottom:.85rem;overflow-x:auto;scrollbar-width:none}.status-tabs button{flex:0 0 auto;min-height:2.5rem;border:1px solid var(--border);border-radius:999px;padding:.45rem .95rem;background:transparent;color:#b8b2c1;font-weight:700;font-size:.84rem;cursor:pointer}.status-tabs button:hover{color:#fff;border-color:#3d3646}.status-tabs button[aria-pressed="true"]{border-color:var(--text);background:var(--text);color:#0b0910}.notice{margin-bottom:1rem;padding:.85rem 1rem;border:1px solid #324137;border-radius:.8rem;background:#121b16;color:#b8d7c2}.page-header{display:flex;align-items:end;justify-content:space-between;gap:1rem;margin-bottom:1rem}h1{margin:.2rem 0;font-size:clamp(2.25rem,4.5vw,3.25rem);letter-spacing:-.04em;line-height:1}.page-header p:last-child{margin:0;color:var(--text-subtle)}.primary,.secondary,.icon-button,.text-button,.picker-option{font:inherit}.primary{border:0;border-radius:.7rem;padding:.75rem 1rem;background:var(--button-primary-bg);color:var(--button-primary-fg);font-weight:800;cursor:pointer}.secondary{border:1px solid #393240;border-radius:.7rem;padding:.7rem .95rem;background:#17131c;color:var(--text);font-weight:700;cursor:pointer}.primary:disabled,.secondary:disabled{opacity:.55;cursor:not-allowed}label,.field{display:grid;gap:.35rem;color:var(--text-muted);font-size:.8rem}input,select,textarea{width:100%;border:1px solid var(--border-strong);border-radius:.65rem;padding:.7rem;background:var(--surface-input);color:var(--text)}.wide{grid-column:1/-1}.checkbox{display:flex;align-items:center;gap:.6rem}.checkbox input{width:auto}.sort-control{display:flex;align-items:center;gap:.55rem;color:var(--text-subtle);font-size:.78rem}.sort-control span{white-space:nowrap}.gig-list{min-height:0;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:#6d4bb8 transparent;padding-right:.4rem}
.month-heading{display:flex;align-items:center;gap:.9rem;margin:0;padding:1.15rem .25rem .5rem;color:#d8d0e4;font-size:.78rem;font-weight:700;letter-spacing:.17em;text-transform:uppercase}.month-heading:first-child{padding-top:.35rem}.month-label{white-space:nowrap}.month-rule{flex:1;height:1px;background:linear-gradient(90deg,rgba(157,92,255,.55),rgba(157,92,255,.08))}.month-count{color:var(--text-subtle);font-size:.8rem;font-weight:500;letter-spacing:0;text-transform:none;white-space:nowrap}
.gig-row{display:grid;grid-template-columns:3.1rem minmax(0,1fr) auto 1rem;gap:.8rem;align-items:center;padding:.6rem .75rem;border-bottom:1px solid #242029;border-radius:.7rem;color:inherit;text-decoration:none}.gig-row:hover{background:#141119}.gig-row:focus-visible{outline:2px solid #9c82d9;outline-offset:-2px}
.gig-row[data-reference]{border-bottom-color:transparent;background:linear-gradient(90deg,rgba(139,92,246,.17),rgba(139,92,246,.06));box-shadow:inset 0 0 0 1px rgba(167,139,250,.55)}.gig-row[data-reference]:hover{background:linear-gradient(90deg,rgba(139,92,246,.23),rgba(139,92,246,.09))}
.reference-badge{display:inline-flex;flex:none;align-items:center;gap:.3rem;padding:.12rem .5rem;border:1px solid rgba(167,139,250,.5);border-radius:999px;background:rgba(139,92,246,.2);color:#e3d6ff;font-size:.7rem;font-weight:700;white-space:nowrap}.reference-badge[data-kind=last]{background:transparent;color:#b9a5dc}
.date{display:grid;place-items:center;align-content:center;gap:.05rem;height:3rem;border-radius:.7rem;background:#1c1822;line-height:1}.date strong{font-size:1.2rem}.date span{font-size:.68rem;color:#9a93a4;text-transform:uppercase}
.main{display:grid;gap:.15rem;min-width:0}.title-line{display:flex;align-items:center;gap:.5rem;min-width:0}.gig-title{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:1rem}.meta{overflow:hidden;color:#9a93a4;font-size:.8rem;text-overflow:ellipsis;white-space:nowrap}
.chip-line{display:flex;align-items:center;gap:.4rem;min-width:0;overflow:hidden}.chip-line :deep(.status-chip){padding:.05rem .5rem;font-size:.7rem}.dot{color:#6b6475;font-size:.7rem}.visibility{padding:.1rem .45rem;border-radius:.4rem;background:#1c1822;color:#a39cad;font-size:.66rem;font-weight:700;letter-spacing:.04em;text-transform:uppercase}.visibility[data-public=true]{background:#1a2030;color:#aebff8}
.right{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}.right strong{display:block}.right span{display:block;color:#9a93a4;font-size:.82rem}.night-note{display:block;color:#9a93a4;font-size:.72rem}.chevron{width:1rem;height:1rem;color:#8d8696}
.gigs-page :deep(.filter-system){gap:.6rem;margin-bottom:.6rem}.gigs-page :deep(.results-toolbar>strong){font-size:.9rem;font-weight:600}
.empty{padding:2rem;border:1px dashed #302a38;border-radius:1rem;color:#817a8b}.error{color:#ff9c9c}

.modal-backdrop{position:fixed;inset:0;z-index:var(--z-modal);display:grid;place-items:center;padding:1rem;background:rgba(4,3,6,.78);backdrop-filter:blur(10px)}.modal-card{width:min(940px,100%);max-height:calc(100dvh - 2rem);overflow:auto;border:1px solid #342d3b;border-radius:1.2rem;background:#0d0b10;box-shadow:0 28px 100px rgba(0,0,0,.6)}.modal-header{position:sticky;top:0;z-index:4;display:flex;align-items:flex-start;justify-content:space-between;gap:1rem;padding:1.25rem 1.35rem;border-bottom:1px solid #27222d;background:rgba(13,11,16,.96);backdrop-filter:blur(12px)}.modal-header h2{margin:.12rem 0 .2rem;font-size:1.8rem;letter-spacing:-.035em}.modal-header p:last-child{margin:0;color:#837b8c;font-size:.86rem}.icon-button{display:grid;width:2.35rem;height:2.35rem;place-items:center;border:1px solid #342e3b;border-radius:.7rem;background:#151119;color:#c8c0d0;font-size:1.15rem;cursor:pointer}.modal-form{padding:0 1.35rem 1.35rem}.form-section{display:grid;grid-template-columns:10rem minmax(0,1fr);gap:1.2rem;padding:1.25rem 0;border-bottom:1px solid #211d25}.section-heading{display:grid;align-content:start;gap:.25rem}.section-heading strong{color:#f4eff8}.section-heading span{color:var(--text-subtle);font-size:.75rem;line-height:1.45}.form-grid,.compact-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:.8rem}.timing-grid{grid-template-columns:1.35fr .8fr 1.35fr}.relation-grid{align-items:start}.field-label{color:var(--text-muted)}.picker{position:relative}.picker-input-row{display:flex;gap:.45rem}.picker-input-row input{min-width:0}.text-button{border:1px solid var(--border-strong);border-radius:.65rem;padding:0 .7rem;background:#151119;color:#aaa3b3;cursor:pointer}.picker-menu{position:absolute;z-index:7;top:calc(100% + .35rem);left:0;right:0;max-height:15rem;overflow:auto;padding:.35rem;border:1px solid #39313f;border-radius:.75rem;background:#131017;box-shadow:0 16px 45px rgba(0,0,0,.45)}.picker-option{display:flex;width:100%;align-items:center;justify-content:space-between;gap:.75rem;border:0;border-radius:.55rem;padding:.65rem .7rem;background:transparent;color:#f4eff8;text-align:left;cursor:pointer}.picker-option[data-active=true],.picker-option[data-selected=true]{background:#211a29}.picker-option strong{display:flex;align-items:center;gap:.45rem;min-width:0;overflow-wrap:anywhere}.create-option strong{color:#d7c6ef}.picker-option span{color:var(--text-subtle);font-size:.72rem}.picker-empty{padding:.8rem;color:var(--text-subtle);font-size:.78rem}.inline-create-header{display:flex;align-items:center;justify-content:space-between;gap:.75rem;color:#f4eff8;font-size:.82rem}.inline-create-header .text-button{padding:.35rem .6rem;font-size:.72rem}.inline-create{display:grid;gap:.75rem;margin-top:.35rem;padding:.8rem;border:1px solid #302938;border-radius:.8rem;background:#121016}.compact-grid{gap:.6rem}.compact-grid label{font-size:.75rem}.inline-create .secondary{justify-self:start;font-size:.78rem}.modal-error{margin:1rem 0 0}.modal-actions{position:sticky;bottom:-1.35rem;z-index:4;display:flex;justify-content:flex-end;gap:.65rem;margin:0 -1.35rem -1.35rem;padding:1rem 1.35rem;border-top:1px solid #27222d;background:rgba(13,11,16,.96);backdrop-filter:blur(12px)}

@media(max-width:900px){.form-section{grid-template-columns:1fr;gap:.75rem}.section-heading{max-width:34rem}.timing-grid{grid-template-columns:repeat(2,1fr)}}
@media(max-width:650px){.page-header{margin-bottom:.75rem}.page-header .primary{flex:none;padding:.65rem .9rem}.page-header p:last-child{font-size:.85rem}.form-grid,.compact-grid,.timing-grid{grid-template-columns:1fr}.wide{grid-column:auto}.gig-row{grid-template-columns:2.9rem minmax(0,1fr) auto 1rem;gap:.6rem;padding-inline:.5rem}.gigs-page :deep(.primary-row){flex-wrap:nowrap;padding:.5rem}.gigs-page :deep(.primary-controls){grid-template-columns:minmax(0,1fr) 7.5rem}.gigs-page :deep(.primary-controls>:first-child){grid-column:auto}.gigs-page :deep(.more-filters){position:relative;flex:none;width:2.75rem;min-width:0;padding:0}.gigs-page :deep(.more-label),.gigs-page :deep(.more-filters .caret){position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}.gigs-page :deep(.advanced-row){grid-template-columns:repeat(2,minmax(0,1fr))}.gigs-page :deep(.results-toolbar){flex-direction:row;align-items:center}.gigs-page :deep(.toolbar-actions){width:auto}.gigs-page :deep(.toolbar-actions select){width:auto;max-width:11rem}.modal-backdrop{padding:0}.modal-card{width:100%;height:100dvh;max-height:none;border:0;border-radius:0}.modal-header{padding:1rem}.modal-form{padding:0 1rem 1rem}.form-section{padding:1rem 0}.modal-actions{bottom:-1rem;margin:0 -1rem -1rem;padding:1rem}.modal-actions .primary,.modal-actions .secondary{flex:1}}
</style>
